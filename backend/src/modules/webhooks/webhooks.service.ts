import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { minorToMajorString } from '../../common/money/money.math';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { LedgerService } from '../ledger/ledger.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';
import { KoraWebhookAckDto, KoraWebhookDto } from './webhooks.dto';

@Injectable()
export class WebhooksService {
  constructor(
    private readonly payments: PaymentsService,
    private readonly ledger: LedgerService,
    private readonly notifications: NotificationsService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly logger: StructuredLoggerService,
  ) {}

  /**
   * Handles incoming Kora webhooks in strict verification order (BLUEPRINT §4 Phase 3A):
   * 1. Verify x-korapay-signature BEFORE any DB or Redis query (fail with 401 on mismatch)
   * 2. Deduplicate against Redis + Postgres WebhookEvent
   * 3. Query Kora GET /merchant/api/v1/charges/:reference (never trust webhook body amounts blindly)
   * 4. Atomically update Contribution + LedgerEntry + Flow + FlowMember inside one Prisma $transaction
   * 5. Emit SSE (done inside LedgerService) and enqueue receipt email via pg-boss
   */
  async handleKoraWebhook(
    signatureHeader: string | undefined,
    payload: KoraWebhookDto,
    rawBodyText?: string,
  ): Promise<KoraWebhookAckDto> {
    // Step 1: Signature check BEFORE any database or cache access.
    const signatureValid = this.payments.verifyWebhookSignature(signatureHeader, payload?.data);
    if (!signatureValid) {
      this.logger.warn('webhook_signature_invalid', {
        event: payload?.event,
        hasSignature: Boolean(signatureHeader),
      });
      throw new UnauthorizedException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Invalid webhook signature.',
      });
    }

    const event = String(payload.event ?? '').trim();
    const data = payload.data ?? {};
    const primaryRef = typeof data.reference === 'string' ? data.reference.trim() : '';
    const merchantRef =
      typeof data.payment_reference === 'string' && data.payment_reference.trim()
        ? data.payment_reference.trim()
        : primaryRef;

    if (!primaryRef && !merchantRef) {
      this.logger.warn('webhook_missing_reference', { event });
      return { received: true, event };
    }

    const eventId = `${event}:${merchantRef || primaryRef}`;
    const payloadHash = createHash('sha256')
      .update(rawBodyText ?? JSON.stringify(payload))
      .digest('hex');

    /*
     * Kora Webhook Retry Policy (kora_docs/getting_started/webhook.md):
     * Kora periodically retries webhook notifications for up to 72 hours whenever our server
     * times out or responds with a non-200 status. We check both fast Upstash Redis completion
     * cache and the permanent unique WebhookEvent table before hitting Kora or mutating ledger rows.
     */
    const redisKey = `rf:wh:done:kora:${eventId}`;
    const redisClient = this.redis.getClient();
    if (redisClient) {
      const cached = await redisClient.get<string>(redisKey);
      if (cached) {
        return { received: true, duplicate: true, event };
      }
    }

    const existingEvent = await this.prisma.webhookEvent.findUnique({
      where: { eventId },
      select: { id: true },
    });
    if (existingEvent) {
      return { received: true, duplicate: true, event };
    }

    if (event === 'charge.success') {
      // Step 3: Trust Kora's authoritative GET /charges/:reference response, never webhook data.amount.
      const koraLookupRef = primaryRef || merchantRef;
      const verified = await this.payments.verifyCharge(koraLookupRef);
      if (verified.status !== 'success') {
        this.logger.warn('webhook_verify_not_success', {
          event,
          reference: koraLookupRef,
          verifiedStatus: verified.status,
        });
        return { received: true, event };
      }

      // Step 4: Single atomic Prisma $transaction (+ P2002 concurrency protection).
      const confirmed = await this.ledger.confirmVerifiedKoraContribution({
        reference: merchantRef || koraLookupRef,
        alternateReference: primaryRef || verified.reference,
        verified,
        providerEventId: eventId,
        payloadHash,
        koraWebhookRef: primaryRef || verified.reference,
      });

      if (redisClient) {
        await redisClient.set(redisKey, '1', { ex: 86_400 }).catch(() => undefined);
      }

      if (confirmed.alreadyProcessed) {
        return { received: true, duplicate: true, event };
      }

      // Step 5: Queue receipt email asynchronously via pg-boss (failures logged, never break 200 ack).
      if (confirmed.credited && confirmed.recipientEmail) {
        try {
          await this.notifications.enqueueContributionReceipt({
            contributionId: confirmed.contributionId,
            recipientEmail: confirmed.recipientEmail,
            recipientName: confirmed.recipientName,
            flowTitle: confirmed.flowTitle,
            flowSlug: confirmed.flowSlug,
            currency: confirmed.currency,
            amountMajor: minorToMajorString(confirmed.creditedAmountKobo),
            receiptCode: confirmed.receiptCode,
            reference: merchantRef || koraLookupRef,
          });
        } catch (err) {
          this.logger.error('webhook_receipt_enqueue_failed', {
            reference: merchantRef || koraLookupRef,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      return { received: true, duplicate: false, event };
    }

    if (event === 'charge.failed') {
      await this.ledger.markKoraChargeFailed({
        reference: merchantRef || primaryRef,
        alternateReference: primaryRef,
        providerEventId: eventId,
        payloadHash,
      });
      if (redisClient) {
        await redisClient.set(redisKey, '1', { ex: 86_400 }).catch(() => undefined);
      }
      return { received: true, duplicate: false, event };
    }

    if (event === 'transfer.success' || event === 'transfer.failed') {
      const payoutRef = primaryRef || merchantRef;
      const verifiedPayout = await this.payments.verifyPayout(payoutRef);
      if (verifiedPayout.status === 'success') {
        await this.ledger.applyPayoutDebit({
          koraPayoutRef: payoutRef,
          feeMinor: verifiedPayout.feeMinor,
          traceId: verifiedPayout.traceId,
          providerEventId: eventId,
          payloadHash,
        });
      } else if (verifiedPayout.status === 'failed') {
        await this.ledger.compensateFailedPayout({
          koraPayoutRef: payoutRef,
          reason: verifiedPayout.message || 'Transfer failed on Kora.',
        });
      }
      if (redisClient) {
        await redisClient.set(redisKey, '1', { ex: 86_400 }).catch(() => undefined);
      }
      return { received: true, duplicate: false, event };
    }

    this.logger.log('webhook_event_logged', {
      event,
      reference: merchantRef || primaryRef,
    });
    return { received: true, event };
  }
}
