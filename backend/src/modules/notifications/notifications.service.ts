import { Injectable, OnModuleInit } from '@nestjs/common';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueService } from '../../common/queue/queue.service';

export interface ContributionReceiptEmailPayload {
  contributionId: string;
  recipientEmail: string;
  recipientName: string;
  flowTitle: string;
  flowSlug: string;
  currency: string;
  amountMajor: string;
  receiptCode: string;
  reference: string;
}

export interface GenericEmailJobPayload {
  notificationId?: string;
  recipientEmail: string;
  subject: string;
  html: string;
  template: string;
  metadata?: Record<string, string>;
}

export const QUEUE_SEND_CONTRIBUTION_RECEIPT = 'send-contribution-receipt';
export const QUEUE_SEND_GENERIC_EMAIL = 'send-generic-email';

@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async onModuleInit(): Promise<void> {
    const boss = this.queue.getClient();
    if (!boss) {
      return;
    }

    try {
      await boss.createQueue(QUEUE_SEND_CONTRIBUTION_RECEIPT);
      await boss.createQueue(QUEUE_SEND_GENERIC_EMAIL);

      await boss.work<ContributionReceiptEmailPayload & { notificationId?: string }>(
        QUEUE_SEND_CONTRIBUTION_RECEIPT,
        async (jobs) => {
          const list = Array.isArray(jobs) ? jobs : [jobs];
          for (const job of list) {
            await this.deliverContributionReceipt(job.data);
          }
        },
      );

      await boss.work<GenericEmailJobPayload>(QUEUE_SEND_GENERIC_EMAIL, async (jobs) => {
        const list = Array.isArray(jobs) ? jobs : [jobs];
        for (const job of list) {
          await this.deliverGenericEmail(job.data);
        }
      });

      this.logger.log('notifications_worker_registered', {
        queues: [QUEUE_SEND_CONTRIBUTION_RECEIPT, QUEUE_SEND_GENERIC_EMAIL],
      });
    } catch (err) {
      this.logger.warn('notifications_worker_registration_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async enqueueContributionReceipt(payload: ContributionReceiptEmailPayload): Promise<void> {
    if (!payload.recipientEmail) return;

    const record = await this.prisma.notification.create({
      data: {
        recipient: payload.recipientEmail,
        channel: NotificationChannel.EMAIL,
        template: 'contribution_receipt',
        status: NotificationStatus.QUEUED,
      },
    });

    const boss = this.queue.getClient();
    if (!boss) {
      this.logger.warn('receipt_email_skipped_queue_unavailable', {
        notificationId: record.id,
        reference: payload.reference,
      });
      return;
    }

    await boss.send(
      QUEUE_SEND_CONTRIBUTION_RECEIPT,
      { ...payload, notificationId: record.id },
      {
        singletonKey: `receipt:${payload.contributionId}`,
        retryLimit: 3,
        retryDelay: 30,
      },
    );
  }

  async enqueueTemplateEmail(params: {
    recipientEmail: string;
    template: 'pledge_reminder' | 'flow_update_blast' | 'member_nudge' | 'me_magic_link';
    subject: string;
    html: string;
    singletonKey?: string;
    metadata?: Record<string, string>;
  }): Promise<void> {
    if (!params.recipientEmail || !params.recipientEmail.includes('@')) return;

    const record = await this.prisma.notification.create({
      data: {
        recipient: params.recipientEmail.toLowerCase(),
        channel: NotificationChannel.EMAIL,
        template: params.template,
        status: NotificationStatus.QUEUED,
      },
    });

    const boss = this.queue.getClient();
    if (!boss) {
      return;
    }

    await boss.send(
      QUEUE_SEND_GENERIC_EMAIL,
      {
        notificationId: record.id,
        recipientEmail: params.recipientEmail.toLowerCase(),
        subject: params.subject,
        html: params.html,
        template: params.template,
        metadata: params.metadata,
      },
      {
        ...(params.singletonKey ? { singletonKey: params.singletonKey } : {}),
        retryLimit: 2,
        retryDelay: 30,
      },
    );
  }

  async logWhatsAppNotification(recipient: string, template: string): Promise<void> {
    await this.prisma.notification.create({
      data: {
        recipient,
        channel: NotificationChannel.WHATSAPP_LINK,
        template,
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });
  }

  private async deliverContributionReceipt(
    payload: ContributionReceiptEmailPayload & { notificationId?: string },
  ): Promise<void> {
    const appUrl = (process.env.PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
    const receiptUrl = `${appUrl}/r/${encodeURIComponent(payload.receiptCode)}`;

    await this.deliverGenericEmail({
      notificationId: payload.notificationId,
      recipientEmail: payload.recipientEmail,
      subject: `Receipt for ${payload.flowTitle} (${payload.receiptCode})`,
      html: `<p>Hi ${escapeHtml(payload.recipientName)},</p><p>Your contribution of <strong>${escapeHtml(payload.currency)} ${escapeHtml(payload.amountMajor)}</strong> to <strong>${escapeHtml(payload.flowTitle)}</strong> has been verified.</p><p>Receipt Code: <strong>${escapeHtml(payload.receiptCode)}</strong></p><p><a href="${receiptUrl}">View or verify your receipt</a></p>`,
      template: 'contribution_receipt',
      metadata: { reference: payload.reference, receiptCode: payload.receiptCode },
    });
  }

  private async deliverGenericEmail(payload: GenericEmailJobPayload): Promise<void> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'receipts@riveflow.live';

    if (!apiKey || apiKey === 're_replace_me') {
      this.logger.log('email_dry_run', {
        template: payload.template,
        to: payload.recipientEmail,
        subject: payload.subject,
        ...(payload.metadata ?? {}),
      });
      if (payload.notificationId) {
        await this.prisma.notification.update({
          where: { id: payload.notificationId },
          data: { status: NotificationStatus.SENT, sentAt: new Date() },
        });
      }
      return;
    }

    try {
      const sendViaResend = async (senderEmail: string) =>
        fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: `RiveFlow <${senderEmail}>`,
            to: [payload.recipientEmail],
            subject: payload.subject,
            html: payload.html,
          }),
          signal: AbortSignal.timeout(10_000),
        });

      let res = await sendViaResend(fromEmail);

      if (!res.ok) {
        const text = await res.text();
        if (
          res.status === 403 &&
          text.toLowerCase().includes('domain is not verified') &&
          fromEmail !== 'onboarding@resend.dev'
        ) {
          this.logger.warn('resend_domain_unverified_fallback', {
            fromEmail,
            template: payload.template,
          });
          res = await sendViaResend('onboarding@resend.dev');
          if (!res.ok) {
            const fallbackText = await res.text();
            throw new Error(`Resend HTTP ${res.status}: ${fallbackText}`);
          }
        } else {
          throw new Error(`Resend HTTP ${res.status}: ${text}`);
        }
      }

      if (payload.notificationId) {
        await this.prisma.notification.update({
          where: { id: payload.notificationId },
          data: { status: NotificationStatus.SENT, sentAt: new Date() },
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error('email_delivery_failed', {
        template: payload.template,
        error: message,
      });
      if (payload.notificationId) {
        await this.prisma.notification.update({
          where: { id: payload.notificationId },
          data: { status: NotificationStatus.FAILED, error: message },
        });
      }
      throw err;
    }
  }
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
