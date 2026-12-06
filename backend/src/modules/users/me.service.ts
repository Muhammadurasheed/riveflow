import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ContributionStatus, IdentityMode } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AnonymizeMeResponseDto, MeHistoryResponseDto } from './me.dto';

const MAGIC_TTL_SEC = 1800; // 30 minutes

@Injectable()
export class MeService {
  private readonly fallbackMagicTokens = new Map<string, { email: string; expiresAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly notifications: NotificationsService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async requestMagicLink(rawEmail: string): Promise<{ sent: true }> {
    const email = rawEmail.trim().toLowerCase();
    const rawToken = randomBytes(24).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    const client = this.redis.getClient();
    if (client) {
      await client.set(`rf:magic:${tokenHash}`, email, { ex: MAGIC_TTL_SEC });
    } else {
      this.fallbackMagicTokens.set(tokenHash, {
        email,
        expiresAt: Date.now() + MAGIC_TTL_SEC * 1000,
      });
    }

    const appUrl = (process.env.PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
    const magicUrl = `${appUrl}/me?token=${encodeURIComponent(rawToken)}`;

    await this.notifications
      .enqueueTemplateEmail({
        recipientEmail: email,
        template: 'me_magic_link',
        subject: 'Your RiveFlow contribution history link',
        html: `<p>Tap the link below to view your verified RiveFlow receipts or manage your contributor privacy data (expires in 30 minutes):</p><p><a href="${magicUrl}">Open My Contributions</a></p>`,
      })
      .catch(() => undefined);

    if (process.env.NODE_ENV !== 'production' && (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === 're_replace_me')) {
      this.logger.log('me_magic_link_dev_preview', { email, magicUrl });
    }

    return { sent: true };
  }

  async getHistory(rawToken: string | undefined): Promise<MeHistoryResponseDto> {
    const email = await this.resolveMagicTokenEmail(rawToken, false);

    const rows = await this.prisma.contribution.findMany({
      where: {
        contributorEmail: email,
        status: ContributionStatus.SUCCESS,
      },
      include: {
        flow: { select: { title: true, slug: true } },
      },
      orderBy: { paidAt: 'desc' },
      take: 200,
    });

    return {
      email,
      count: rows.length,
      items: rows.map((c) => ({
        id: c.id,
        reference: c.reference,
        receiptCode: c.receiptCode,
        flowTitle: c.flow.title,
        flowSlug: c.flow.slug,
        currency: c.currency,
        paymentCurrency: c.paymentCurrency,
        amountKobo: c.amountKobo.toString(),
        source: c.source,
        identityMode: c.identityMode,
        amountHidden: c.amountHidden,
        message: c.message,
        paidAt: (c.paidAt ?? c.createdAt).toISOString(),
      })),
    };
  }

  /**
   * Permanently removes personal PII (email, displayName, message) from past contributions
   * while preserving every immutable LedgerEntry and Flow.raisedKobo balance intact.
   */
  async anonymizeMyData(rawToken: string | undefined): Promise<AnonymizeMeResponseDto> {
    const email = await this.resolveMagicTokenEmail(rawToken, true);

    const updatedCount = await this.prisma.$transaction(async (tx) => {
      const res = await tx.contribution.updateMany({
        where: { contributorEmail: email },
        data: {
          contributorEmail: null,
          displayName: 'Deleted contributor',
          message: null,
          identityMode: IdentityMode.ANON_TO_ALL,
          amountHidden: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'CONTRIBUTOR_DATA_ANONYMIZED',
          entity: 'Contribution',
          after: { anonymizedCount: res.count },
        },
      });

      return res.count;
    });

    return { anonymized: true, recordsUpdated: updatedCount };
  }

  private async resolveMagicTokenEmail(
    rawToken: string | undefined,
    consume: boolean,
  ): Promise<string> {
    if (!rawToken || !rawToken.trim()) {
      throw new UnauthorizedException({
        code: 'MAGIC_TOKEN_REQUIRED',
        message: 'Sign in using the email magic link first.',
      });
    }

    const tokenHash = createHash('sha256').update(rawToken.trim()).digest('hex');
    const client = this.redis.getClient();

    if (client) {
      const stored = await client.get<string>(`rf:magic:${tokenHash}`);
      if (!stored) {
        throw new UnauthorizedException({
          code: 'MAGIC_TOKEN_INVALID',
          message: 'This magic link expired or was already used. Request a fresh link.',
        });
      }
      if (consume) {
        await client.del(`rf:magic:${tokenHash}`).catch(() => undefined);
      }
      return stored;
    }

    const entry = this.fallbackMagicTokens.get(tokenHash);
    if (!entry || entry.expiresAt < Date.now()) {
      this.fallbackMagicTokens.delete(tokenHash);
      throw new UnauthorizedException({
        code: 'MAGIC_TOKEN_INVALID',
        message: 'This magic link expired or was already used. Request a fresh link.',
      });
    }
    if (consume) {
      this.fallbackMagicTokens.delete(tokenHash);
    }
    return entry.email;
  }
}
