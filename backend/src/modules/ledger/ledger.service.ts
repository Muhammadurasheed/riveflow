import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContributionSource,
  ContributionStatus,
  FeePayer,
  IdentityMode,
  LedgerEntryKind,
  LedgerEntryType,
  PayoutSagaState,
  PayoutStatus,
  Prisma,
  SettlementStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { EventBusService, FlowStreamEvent } from '../../common/events/event-bus.service';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import {
  computeMemberStatus,
  convertMinorByRate,
} from '../../common/money/money.math';
import { PrismaService } from '../../common/prisma/prisma.service';
import { effectiveVisibility } from '../../common/privacy/effective-visibility';
import { VerifiedKoraCharge } from '../payments/payments.service';
import { LedgerEntryResponseDto, RecordCashDto } from './ledger.dto';

export interface ConfirmKoraContributionResult {
  credited: boolean;
  alreadyProcessed: boolean;
  contributionId: string;
  flowId: string;
  flowSlug: string;
  receiptCode: string;
  creditedAmountKobo: bigint;
  currency: string;
  amountMismatchFlag: boolean;
  recipientEmail: string | null;
  recipientName: string;
  flowTitle: string;
  streamEvent?: FlowStreamEvent;
}

@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly logger: StructuredLoggerService,
  ) {}

  /**
   * Atomically confirms a Kora-verified charge in ONE Prisma $transaction:
   * - Enforces idempotency via WebhookEvent unique (provider + eventId) + guarded Contribution status update
   * - Credits amount_accepted (never blind webhook body.data.amount) and flags mismatches
   * - Records in-flight payments cleanly even if the Flow was recently paused or closed
   * - Separates instant bank_transfer settlement from pending card settlement
   * - Updates FlowMember.paidKobo + status inside the same transaction
   */
  async confirmVerifiedKoraContribution(params: {
    reference: string;
    alternateReference?: string;
    verified: VerifiedKoraCharge;
    providerEventId?: string;
    payloadHash?: string;
    koraWebhookRef?: string;
  }): Promise<ConfirmKoraContributionResult> {
    const result = await this.prisma.$transaction(async (tx) => {
      const refCandidates = [params.reference, params.alternateReference].filter(
        (v): v is string => Boolean(v && v.trim()),
      );
      const contribution = await tx.contribution.findFirst({
        where: {
          OR: [
            { reference: { in: refCandidates } },
            { koraReference: { in: refCandidates } },
          ],
        },
      });

      if (!contribution) {
        throw new NotFoundException({
          code: 'CONTRIBUTION_NOT_FOUND',
          message: `No contribution found for reference ${params.reference}.`,
        });
      }

      // Lock the Flow row so concurrent transactions serialize balanceAfterKobo accurately.
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Flow" WHERE id = ${contribution.flowId} FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
      }

      const flow = await tx.flow.findUniqueOrThrow({ where: { id: contribution.flowId } });

      // Idempotency guard #1: insert unique WebhookEvent inside the atomic tx.
      if (params.providerEventId) {
        try {
          await tx.webhookEvent.create({
            data: {
              provider: 'kora',
              eventId: params.providerEventId,
              payloadHash: params.payloadHash ?? '',
            },
          });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return {
              credited: false,
              alreadyProcessed: true,
              contributionId: contribution.id,
              flowId: flow.id,
              flowSlug: flow.slug,
              receiptCode: contribution.receiptCode,
              creditedAmountKobo: contribution.amountKobo,
              currency: contribution.currency,
              amountMismatchFlag: contribution.amountMismatchFlag,
              recipientEmail: contribution.contributorEmail,
              recipientName: contribution.displayName,
              flowTitle: flow.title,
            };
          }
          throw err;
        }
      }

      // Determine credited amount in Flow's target currency using Kora's authoritative amount_accepted.
      const { creditedTargetMinor, amountMismatchFlag } = this.resolveCreditedAmount(
        contribution,
        params.verified,
      );

      // Idempotency guard #2: conditional status transition inside the locked tx.
      // Bank transfers and Pay-with-Bank settle instantly; card payments clear T+1 (24h).
      const isInstantChannel =
        params.verified.paymentMethod === 'bank_transfer' ||
        params.verified.paymentMethod === 'pay_with_bank';
      const isInstantSettlement =
        isInstantChannel &&
        contribution.currency === 'NGN' &&
        contribution.paymentCurrency === 'NGN';
      const nextSettlementStatus = isInstantSettlement
        ? SettlementStatus.SETTLED
        : SettlementStatus.PENDING_SETTLEMENT;

      const feeForSettlement =
        flow.feePayer === FeePayer.ORGANISER ? params.verified.feeMinor : 0n;
      const netSettledIncrement = isInstantSettlement
        ? creditedTargetMinor > feeForSettlement
          ? creditedTargetMinor - feeForSettlement
          : 0n
        : 0n;

      const effectiveFee =
        params.verified.feeMinor > 0n ? params.verified.feeMinor : contribution.feeKobo;
      const effectiveNet =
        flow.feePayer === FeePayer.ORGANISER
          ? creditedTargetMinor > effectiveFee
            ? creditedTargetMinor - effectiveFee
            : 0n
          : creditedTargetMinor;

      const paidAt = new Date();
      const claimed = await tx.contribution.updateMany({
        where: {
          id: contribution.id,
          status: { not: ContributionStatus.SUCCESS },
        },
        data: {
          status: ContributionStatus.SUCCESS,
          settlementStatus: nextSettlementStatus,
          paymentChannel: params.verified.paymentMethod ?? contribution.paymentChannel,
          koraReference: params.koraWebhookRef ?? params.verified.reference,
          amountKobo: creditedTargetMinor,
          feeKobo: effectiveFee,
          netKobo: effectiveNet,
          amountMismatchFlag,
          paidAt,
        },
      });

      if (claimed.count === 0) {
        return {
          credited: false,
          alreadyProcessed: true,
          contributionId: contribution.id,
          flowId: flow.id,
          flowSlug: flow.slug,
          receiptCode: contribution.receiptCode,
          creditedAmountKobo: contribution.amountKobo,
          currency: contribution.currency,
          amountMismatchFlag: contribution.amountMismatchFlag,
          recipientEmail: contribution.contributorEmail,
          recipientName: contribution.displayName,
          flowTitle: flow.title,
        };
      }

      const nextRaised = flow.raisedKobo + creditedTargetMinor;
      const nextSettledAvailable = flow.settledAvailableKobo + netSettledIncrement;
      const balanceAfterKobo = nextRaised + flow.cashRecordedKobo - flow.releasedKobo;

      await tx.flow.update({
        where: { id: flow.id },
        data: {
          raisedKobo: nextRaised,
          settledAvailableKobo: nextSettledAvailable,
          firstPaymentAt: flow.firstPaymentAt ?? paidAt,
        },
      });

      if (contribution.flowMemberId) {
        const member = await tx.flowMember.findUnique({
          where: { id: contribution.flowMemberId },
        });
        if (member) {
          const nextPaid = member.paidKobo + creditedTargetMinor;
          await tx.flowMember.update({
            where: { id: member.id },
            data: {
              paidKobo: nextPaid,
              status: computeMemberStatus(nextPaid, member.shareKobo, member.status),
            },
          });
        }
      }

      const ledgerNote = amountMismatchFlag
        ? `Kora verified ${params.verified.paymentMethod ?? 'checkout'} (amount mismatch flagged: accepted ${creditedTargetMinor.toString()})`
        : `Kora verified ${params.verified.paymentMethod ?? 'checkout'}`;

      await tx.ledgerEntry.create({
        data: {
          flowId: flow.id,
          contributionId: contribution.id,
          type: LedgerEntryType.CREDIT,
          kind: LedgerEntryKind.CONTRIBUTION,
          amountKobo: creditedTargetMinor,
          balanceAfterKobo,
          note: ledgerNote,
        },
      });

      const publicView = effectiveVisibility(
        flow,
        {
          displayName: contribution.displayName,
          contributorEmail: contribution.contributorEmail,
          identityMode: contribution.identityMode,
          amountHidden: contribution.amountHidden,
          amountKobo: creditedTargetMinor,
          message: contribution.message,
        },
        'PUBLIC',
      );

      const streamEvent: FlowStreamEvent = {
        slug: flow.slug,
        type: 'CONTRIBUTION_CONFIRMED',
        raisedKobo: nextRaised.toString(),
        cashRecordedKobo: flow.cashRecordedKobo.toString(),
        contribution: {
          id: contribution.id,
          reference: contribution.reference,
          receiptCode: contribution.receiptCode,
          displayName: publicView.displayName,
          amountKobo: publicView.amountKobo,
          isAnonymous: publicView.isAnonymous,
          amountHidden: publicView.amountHidden,
          message: publicView.message,
          source: ContributionSource.KORA,
          paidAt: paidAt.toISOString(),
        },
        timestamp: paidAt.toISOString(),
      };

      return {
        credited: true,
        alreadyProcessed: false,
        contributionId: contribution.id,
        flowId: flow.id,
        flowSlug: flow.slug,
        receiptCode: contribution.receiptCode,
        creditedAmountKobo: creditedTargetMinor,
        currency: flow.currency,
        amountMismatchFlag,
        recipientEmail: contribution.contributorEmail,
        recipientName: contribution.displayName,
        flowTitle: flow.title,
        streamEvent,
      };
    });

    if (result.credited && result.streamEvent) {
      this.eventBus.emitFlowEvent(result.streamEvent);
      this.logger.log('contribution_confirmed', {
        flowId: result.flowId,
        reference: params.reference,
        creditedAmountKobo: result.creditedAmountKobo.toString(),
        amountMismatchFlag: result.amountMismatchFlag,
      });
    }

    return result;
  }

  /**
   * Marks an unresolved charge FAILED when Kora sends charge.failed or verify reports failed.
   * Never overwrites an already-SUCCESS contribution.
   */
  async markKoraChargeFailed(params: {
    reference: string;
    alternateReference?: string;
    providerEventId?: string;
    payloadHash?: string;
  }): Promise<{ updated: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      if (params.providerEventId) {
        try {
          await tx.webhookEvent.create({
            data: {
              provider: 'kora',
              eventId: params.providerEventId,
              payloadHash: params.payloadHash ?? '',
            },
          });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return { updated: false };
          }
          throw err;
        }
      }

      const refCandidates = [params.reference, params.alternateReference].filter(
        (v): v is string => Boolean(v && v.trim()),
      );

      const res = await tx.contribution.updateMany({
        where: {
          OR: [
            { reference: { in: refCandidates } },
            { koraReference: { in: refCandidates } },
          ],
          status: { in: [ContributionStatus.INITIATED, ContributionStatus.PENDING] },
        },
        data: { status: ContributionStatus.FAILED },
      });

      return { updated: res.count > 0 };
    });
  }

  /**
   * Records offline cash honestly under Flow.cashRecordedKobo (separate from Kora-verified funds).
   */
  async recordCashContribution(
    flowId: string,
    actorId: string,
    dto: RecordCashDto,
  ): Promise<{ contributionId: string; receiptCode: string; cashRecordedKobo: string }> {
    const amountMinor = BigInt(dto.amountKobo);
    if (amountMinor <= 0n) {
      throw new BadRequestException({
        code: 'INVALID_AMOUNT',
        message: 'Cash amount must be greater than zero.',
      });
    }

    const res = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Flow" WHERE id = ${flowId} FOR UPDATE`;
      const flow = await tx.flow.findUnique({ where: { id: flowId } });
      if (!flow) {
        throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
      }
      if (flow.status === 'DRAFT' || flow.status === 'CLOSED') {
        throw new ConflictException({
          code: 'INVALID_FLOW_STATUS',
          message: 'Cash can only be recorded on an Active, Paused, or Under-Review Flow.',
        });
      }

      const paidAt = new Date();
      const reference = `RF-CASH-${randomBytes(5).toString('hex').toUpperCase()}`;
      const receiptCode = `RVR-${randomBytes(4).toString('hex').toUpperCase()}`;

      const contribution = await tx.contribution.create({
        data: {
          flowId,
          flowMemberId: dto.flowMemberId ?? null,
          reference,
          receiptCode,
          currency: flow.currency,
          paymentCurrency: flow.currency,
          amountKobo: amountMinor,
          feeKobo: 0n,
          netKobo: amountMinor,
          source: ContributionSource.CASH_RECORDED,
          status: ContributionStatus.SUCCESS,
          settlementStatus: SettlementStatus.PENDING_SETTLEMENT,
          paymentChannel: 'cash',
          identityMode: IdentityMode.PUBLIC_NAME,
          amountHidden: false,
          displayName: dto.displayName.trim(),
          message: dto.note?.trim() ?? null,
          paidAt,
        },
      });

      const nextCash = flow.cashRecordedKobo + amountMinor;
      const balanceAfterKobo = flow.raisedKobo + nextCash - flow.releasedKobo;

      await tx.flow.update({
        where: { id: flowId },
        data: { cashRecordedKobo: nextCash },
      });

      if (dto.flowMemberId) {
        const member = await tx.flowMember.findFirst({
          where: { id: dto.flowMemberId, flowId },
        });
        if (!member) {
          throw new NotFoundException({
            code: 'MEMBER_NOT_FOUND',
            message: 'Roster member not found on this Flow.',
          });
        }
        const nextPaid = member.paidKobo + amountMinor;
        await tx.flowMember.update({
          where: { id: member.id },
          data: {
            paidKobo: nextPaid,
            status: computeMemberStatus(nextPaid, member.shareKobo, member.status),
          },
        });
      }

      await tx.ledgerEntry.create({
        data: {
          flowId,
          contributionId: contribution.id,
          type: LedgerEntryType.CREDIT,
          kind: LedgerEntryKind.CASH_RECORDED,
          amountKobo: amountMinor,
          balanceAfterKobo,
          note: dto.note?.trim() || `Offline cash recorded by organiser (${dto.displayName.trim()})`,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'CASH_RECORDED',
          entity: 'Contribution',
          entityId: contribution.id,
          after: {
            flowId,
            amountKobo: amountMinor.toString(),
            displayName: dto.displayName.trim(),
          },
        },
      });

      return {
        flow,
        contribution,
        nextCash,
        paidAt,
      };
    });

    this.eventBus.emitFlowEvent({
      slug: res.flow.slug,
      type: 'CASH_RECORDED',
      raisedKobo: res.flow.raisedKobo.toString(),
      cashRecordedKobo: res.nextCash.toString(),
      contribution: {
        id: res.contribution.id,
        reference: res.contribution.reference,
        receiptCode: res.contribution.receiptCode,
        displayName: res.contribution.displayName,
        amountKobo: res.contribution.amountKobo.toString(),
        isAnonymous: false,
        amountHidden: false,
        message: res.contribution.message,
        source: ContributionSource.CASH_RECORDED,
        paidAt: res.paidAt.toISOString(),
      },
      timestamp: res.paidAt.toISOString(),
    });

    return {
      contributionId: res.contribution.id,
      receiptCode: res.contribution.receiptCode,
      cashRecordedKobo: res.nextCash.toString(),
    };
  }

  /**
   * Reverses an offline CASH_RECORDED entry via an immutable compensating ADJUSTMENT debit entry.
   * Never mutates or deletes the original LedgerEntry.
   */
  async reverseCashContribution(
    flowId: string,
    contributionId: string,
    actorId: string,
    reason: string,
  ): Promise<{ reversed: true; cashRecordedKobo: string }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Flow" WHERE id = ${flowId} FOR UPDATE`;
      const flow = await tx.flow.findUnique({ where: { id: flowId } });
      if (!flow) {
        throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
      }

      const contribution = await tx.contribution.findFirst({
        where: { id: contributionId, flowId },
      });
      if (!contribution || contribution.source !== ContributionSource.CASH_RECORDED) {
        throw new NotFoundException({
          code: 'CASH_ENTRY_NOT_FOUND',
          message: 'Offline cash entry not found.',
        });
      }
      if (contribution.status === ContributionStatus.REFUNDED) {
        throw new ConflictException({
          code: 'ALREADY_REVERSED',
          message: 'This cash entry has already been reversed.',
        });
      }

      await tx.contribution.update({
        where: { id: contribution.id },
        data: { status: ContributionStatus.REFUNDED },
      });

      const nextCash =
        flow.cashRecordedKobo > contribution.amountKobo
          ? flow.cashRecordedKobo - contribution.amountKobo
          : 0n;
      const balanceAfterKobo = flow.raisedKobo + nextCash - flow.releasedKobo;

      await tx.flow.update({
        where: { id: flowId },
        data: { cashRecordedKobo: nextCash },
      });

      if (contribution.flowMemberId) {
        const member = await tx.flowMember.findUnique({
          where: { id: contribution.flowMemberId },
        });
        if (member) {
          const nextPaid =
            member.paidKobo > contribution.amountKobo
              ? member.paidKobo - contribution.amountKobo
              : 0n;
          await tx.flowMember.update({
            where: { id: member.id },
            data: {
              paidKobo: nextPaid,
              status: computeMemberStatus(nextPaid, member.shareKobo, member.status),
            },
          });
        }
      }

      await tx.ledgerEntry.create({
        data: {
          flowId,
          contributionId: contribution.id,
          type: LedgerEntryType.DEBIT,
          kind: LedgerEntryKind.ADJUSTMENT,
          amountKobo: contribution.amountKobo,
          balanceAfterKobo,
          note: reason.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'CASH_REVERSED',
          entity: 'Contribution',
          entityId: contribution.id,
          after: { reason: reason.trim(), amountKobo: contribution.amountKobo.toString() },
        },
      });

      return { reversed: true as const, cashRecordedKobo: nextCash.toString() };
    });
  }

  async listEntries(flowId: string, limit = 50): Promise<LedgerEntryResponseDto[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const rows = await this.prisma.ledgerEntry.findMany({
      where: { flowId },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return rows.map((row) => ({
      id: row.id,
      flowId: row.flowId,
      contributionId: row.contributionId,
      payoutId: row.payoutId,
      type: row.type,
      kind: row.kind,
      amountKobo: row.amountKobo.toString(),
      balanceAfterKobo: row.balanceAfterKobo.toString(),
      note: row.note,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  private resolveCreditedAmount(
    contribution: {
      currency: string;
      paymentCurrency: string;
      amountKobo: bigint;
      amountPaidSourceMinor: bigint | null;
      fxRateApplied: string | null;
    },
    verified: VerifiedKoraCharge,
  ): { creditedTargetMinor: bigint; amountMismatchFlag: boolean } {
    // Case 1: Kora charge/verify returned amount directly in Flow target currency (including NGN<->NGN or DCC settled into target currency)
    if (verified.currency === contribution.currency) {
      const creditedTargetMinor =
        verified.amountAcceptedMinor > 0n ? verified.amountAcceptedMinor : contribution.amountKobo;
      const amountMismatchFlag = verified.amountAcceptedMinor !== contribution.amountKobo;
      return { creditedTargetMinor, amountMismatchFlag };
    }

    // Case 2: Kora returned explicit settlement amount in target currency
    if (
      verified.settlementAmountMinor !== null &&
      verified.settlementCurrency === contribution.currency
    ) {
      const creditedTargetMinor = verified.settlementAmountMinor;
      const expectedSource = contribution.amountPaidSourceMinor ?? contribution.amountKobo;
      const amountMismatchFlag =
        verified.amountAcceptedMinor !== expectedSource ||
        creditedTargetMinor !== contribution.amountKobo;
      return { creditedTargetMinor, amountMismatchFlag };
    }

    // Case 3: Cross-currency verified in paymentCurrency — convert accepted amount using locked fxRateApplied
    const expectedSource = contribution.amountPaidSourceMinor ?? verified.amountAcceptedMinor;
    const amountMismatchFlag = verified.amountAcceptedMinor !== expectedSource;
    const creditedTargetMinor = contribution.fxRateApplied
      ? convertMinorByRate(verified.amountAcceptedMinor, contribution.fxRateApplied, 'MULTIPLY')
      : contribution.amountKobo;

    return { creditedTargetMinor, amountMismatchFlag };
  }

  /**
   * Idempotently completes a PayoutRequest Saga after Kora confirms transfer success:
   * TRANSFER_CONFIRMED -> LEDGER_UPDATED -> COMPLETED (PAID).
   * Writes immutable DEBIT LedgerEntry + increments Flow.releasedKobo in one $transaction.
   */
  async applyPayoutDebit(params: {
    payoutId?: string;
    koraPayoutRef?: string;
    feeMinor?: bigint;
    actorId?: string;
    traceId?: string | null;
    providerEventId?: string;
    payloadHash?: string;
  }): Promise<{ applied: boolean; alreadyCompleted: boolean; payoutId: string; flowId: string }> {
    const out = await this.prisma.$transaction(async (tx) => {
      if (params.providerEventId) {
        try {
          await tx.webhookEvent.create({
            data: {
              provider: 'kora',
              eventId: params.providerEventId,
              payloadHash: params.payloadHash ?? '',
            },
          });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            return { applied: false, alreadyCompleted: true, payoutId: params.payoutId ?? '', flowId: '', slug: '', raisedKobo: 0n, cashRecordedKobo: 0n };
          }
          throw err;
        }
      }

      const payout = await tx.payoutRequest.findFirst({
        where: params.payoutId
          ? { id: params.payoutId }
          : { koraPayoutRef: params.koraPayoutRef },
      });

      if (!payout) {
        throw new NotFoundException({
          code: 'PAYOUT_NOT_FOUND',
          message: 'Payout request not found.',
        });
      }

      await tx.$queryRaw`SELECT id FROM "Flow" WHERE id = ${payout.flowId} FOR UPDATE`;
      const flow = await tx.flow.findUniqueOrThrow({ where: { id: payout.flowId } });

      if (
        payout.status === PayoutStatus.PAID ||
        payout.sagaState === PayoutSagaState.COMPLETED
      ) {
        return {
          applied: false,
          alreadyCompleted: true,
          payoutId: payout.id,
          flowId: flow.id,
          slug: flow.slug,
          raisedKobo: flow.raisedKobo,
          cashRecordedKobo: flow.cashRecordedKobo,
        };
      }

      const existingLedger = await tx.ledgerEntry.findFirst({
        where: { payoutId: payout.id, kind: LedgerEntryKind.PAYOUT },
      });
      if (existingLedger) {
        await tx.payoutRequest.update({
          where: { id: payout.id },
          data: { status: PayoutStatus.PAID, sagaState: PayoutSagaState.COMPLETED, paidAt: payout.paidAt ?? new Date() },
        });
        return {
          applied: false,
          alreadyCompleted: true,
          payoutId: payout.id,
          flowId: flow.id,
          slug: flow.slug,
          raisedKobo: flow.raisedKobo,
          cashRecordedKobo: flow.cashRecordedKobo,
        };
      }

      const nextReleased = flow.releasedKobo + payout.amountKobo;
      const balanceAfterKobo = flow.raisedKobo + flow.cashRecordedKobo - nextReleased;
      const paidAt = new Date();

      await tx.flow.update({
        where: { id: flow.id },
        data: { releasedKobo: nextReleased },
      });

      await tx.ledgerEntry.create({
        data: {
          flowId: flow.id,
          payoutId: payout.id,
          type: LedgerEntryType.DEBIT,
          kind: LedgerEntryKind.PAYOUT,
          amountKobo: payout.amountKobo,
          balanceAfterKobo,
          note: `Payout disbursed (${payout.purpose})${params.traceId ? ` · trace ${params.traceId}` : ''}`,
        },
      });

      await tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          status: PayoutStatus.PAID,
          sagaState: PayoutSagaState.COMPLETED,
          feeKobo: params.feeMinor ?? payout.feeKobo,
          paidAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: params.actorId ?? null,
          action: 'PAYOUT_COMPLETED',
          entity: 'PayoutRequest',
          entityId: payout.id,
          after: {
            flowId: flow.id,
            amountKobo: payout.amountKobo.toString(),
            koraPayoutRef: payout.koraPayoutRef,
          },
        },
      });

      return {
        applied: true,
        alreadyCompleted: false,
        payoutId: payout.id,
        flowId: flow.id,
        slug: flow.slug,
        raisedKobo: flow.raisedKobo,
        cashRecordedKobo: flow.cashRecordedKobo,
      };
    });

    if (out.applied && out.slug) {
      this.eventBus.emitFlowEvent({
        slug: out.slug,
        type: 'FLOW_UPDATED',
        raisedKobo: out.raisedKobo.toString(),
        cashRecordedKobo: out.cashRecordedKobo.toString(),
        timestamp: new Date().toISOString(),
      });
      this.logger.log('payout_saga_completed', {
        flowId: out.flowId,
        payoutId: out.payoutId,
      });
    }

    return {
      applied: out.applied,
      alreadyCompleted: out.alreadyCompleted,
      payoutId: out.payoutId,
      flowId: out.flowId,
    };
  }

  /**
   * Transitions a failed/rejected Kora payout cleanly through COMPENSATING -> COMPENSATED (FAILED)
   * without touching Flow.releasedKobo (no DEBIT LedgerEntry was posted).
   */
  async compensateFailedPayout(params: {
    payoutId?: string;
    koraPayoutRef?: string;
    reason: string;
    actorId?: string;
  }): Promise<{ compensated: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const payout = await tx.payoutRequest.findFirst({
        where: params.payoutId
          ? { id: params.payoutId }
          : { koraPayoutRef: params.koraPayoutRef },
      });

      if (!payout || payout.status === PayoutStatus.PAID || payout.sagaState === PayoutSagaState.COMPLETED) {
        return { compensated: false };
      }

      if (payout.sagaState === PayoutSagaState.COMPENSATED && payout.status === PayoutStatus.FAILED) {
        return { compensated: false };
      }

      await tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          status: PayoutStatus.FAILED,
          sagaState: PayoutSagaState.COMPENSATED,
          failureReason: params.reason.slice(0, 240),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: params.actorId ?? null,
          action: 'PAYOUT_COMPENSATED_FAILED',
          entity: 'PayoutRequest',
          entityId: payout.id,
          after: { reason: params.reason },
        },
      });

      return { compensated: true };
    });
  }
}
