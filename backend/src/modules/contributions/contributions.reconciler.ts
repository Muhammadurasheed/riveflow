import { Injectable, OnModuleInit } from '@nestjs/common';
import { ContributionSource, ContributionStatus, PledgeStatus } from '@prisma/client';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { minorToMajorString } from '../../common/money/money.math';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueService } from '../../common/queue/queue.service';
import { LedgerService } from '../ledger/ledger.service';
import { escapeHtml, NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';

export const QUEUE_RECONCILE_PENDING = 'reconcile-pending-contributions';
export const QUEUE_CLEANUP_ABANDONED = 'cleanup-abandoned-contributions';
export const QUEUE_CHECK_DUE_PLEDGES = 'check-due-pledges';

@Injectable()
export class ContributionsReconcilerService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly payments: PaymentsService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async onModuleInit(): Promise<void> {
    const boss = this.queue.getClient();
    if (!boss) return;

    try {
      await boss.createQueue(QUEUE_RECONCILE_PENDING);
      await boss.createQueue(QUEUE_CLEANUP_ABANDONED);
      await boss.createQueue(QUEUE_CHECK_DUE_PLEDGES);

      await boss.work(QUEUE_RECONCILE_PENDING, async () => {
        await this.reconcilePendingOnce();
      });
      await boss.work(QUEUE_CLEANUP_ABANDONED, async () => {
        await this.cleanupAbandonedOnce();
      });
      await boss.work(QUEUE_CHECK_DUE_PLEDGES, async () => {
        await this.checkDuePledgesOnce();
      });

      await boss.schedule(QUEUE_RECONCILE_PENDING, '*/2 * * * *');
      await boss.schedule(QUEUE_CLEANUP_ABANDONED, '*/5 * * * *');
      await boss.schedule(QUEUE_CHECK_DUE_PLEDGES, '0 * * * *');

      this.logger.log('reconciler_schedules_registered', {
        reconcileCron: '*/2 * * * *',
        cleanupCron: '*/5 * * * *',
      });
    } catch (err) {
      this.logger.warn('reconciler_schedule_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * Safety net verifying any PENDING contribution older than 3 minutes directly against Kora.
   * Uses the exact same LedgerService.confirmVerifiedKoraContribution path as webhooks.
   */
  async reconcilePendingOnce(): Promise<{ checked: number; credited: number; failed: number }> {
    if (!this.payments.hasConfiguredCredentials()) {
      return { checked: 0, credited: 0, failed: 0 };
    }

    const threeMinsAgo = new Date(Date.now() - 3 * 60_000);
    const pending = await this.prisma.contribution.findMany({
      where: {
        source: ContributionSource.KORA,
        status: { in: [ContributionStatus.INITIATED, ContributionStatus.PENDING] },
        createdAt: { lt: threeMinsAgo },
      },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });

    let credited = 0;
    let failed = 0;

    for (const item of pending) {
      try {
        const verified = await this.payments.verifyCharge(item.koraReference ?? item.reference);
        if (verified.status === 'success') {
          const result = await this.ledger.confirmVerifiedKoraContribution({
            reference: item.reference,
            alternateReference: verified.reference,
            verified,
          });
          if (result.credited) {
            credited += 1;
            if (result.recipientEmail) {
              await this.notifications
                .enqueueContributionReceipt({
                  contributionId: result.contributionId,
                  recipientEmail: result.recipientEmail,
                  recipientName: result.recipientName,
                  flowTitle: result.flowTitle,
                  flowSlug: result.flowSlug,
                  currency: result.currency,
                  amountMajor: minorToMajorString(result.creditedAmountKobo),
                  receiptCode: result.receiptCode,
                  reference: item.reference,
                })
                .catch(() => undefined);
            }
          }
        } else if (verified.status === 'failed') {
          const updated = await this.ledger.markKoraChargeFailed({
            reference: item.reference,
          });
          if (updated.updated) failed += 1;
        }
      } catch (err) {
        this.logger.warn('reconcile_charge_lookup_error', {
          reference: item.reference,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { checked: pending.length, credited, failed };
  }

  /**
   * Marks checkout sessions left in INITIATED longer than 30 minutes as ABANDONED.
   */
  async cleanupAbandonedOnce(): Promise<{ abandoned: number }> {
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60_000);
    const res = await this.prisma.contribution.updateMany({
      where: {
        source: ContributionSource.KORA,
        status: ContributionStatus.INITIATED,
        createdAt: { lt: thirtyMinsAgo },
      },
      data: { status: ContributionStatus.ABANDONED },
    });

    return { abandoned: res.count };
  }

  async checkDuePledgesOnce(): Promise<{ checked: number; reminded: number }> {
    const horizon = new Date(Date.now() + 24 * 60 * 60_000);
    const duePledges = await this.prisma.pledge.findMany({
      where: {
        status: PledgeStatus.OPEN,
        promisedFor: { lte: horizon },
        flow: { status: 'ACTIVE' },
      },
      include: { flow: { select: { title: true, slug: true, currency: true } } },
      take: 50,
    });

    const dayKey = new Date().toISOString().slice(0, 10);
    const appUrl = (process.env.PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
    let reminded = 0;

    for (const p of duePledges) {
      if (!p.contact.includes('@')) continue;
      const flowUrl = `${appUrl}/f/${encodeURIComponent(p.flow.slug)}?s=link`;
      await this.notifications
        .enqueueTemplateEmail({
          recipientEmail: p.contact,
          template: 'pledge_reminder',
          subject: `Friendly reminder: your pledge to ${p.flow.title}`,
          html: `<p>Hi ${escapeHtml(p.name)},</p><p>Your pledged contribution of <strong>${escapeHtml(p.flow.currency)} ${escapeHtml(minorToMajorString(p.amountKobo))}</strong> to <strong>${escapeHtml(p.flow.title)}</strong> is due.</p><p><a href="${flowUrl}">Complete your contribution</a></p>`,
          singletonKey: `pledge:${p.id}:${dayKey}`,
        })
        .catch(() => undefined);
      reminded += 1;
    }

    return { checked: duePledges.length, reminded };
  }
}
