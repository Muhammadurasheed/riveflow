import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ContributionSource,
  ContributionStatus,
  FlowRole,
  FlowStatus,
  KycTier,
  PayoutRequest,
  PayoutSagaState,
  PayoutStatus,
  SettlementStatus,
  UserRole,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { decryptAccountNumber } from '../../common/crypto/account-cipher';
import { verifyUserPayoutPinOrThrow } from '../../common/crypto/pin-hash';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import { DisburseUncertainError, PaymentsService } from '../payments/payments.service';
import {
  FlowPayoutsOverviewDto,
  PayoutRequestResponseDto,
  PublicPayoutVerifyDto,
  RequestPayoutDto,
} from './payouts.dto';

export const TIER_1_SINGLE_PAYOUT_CAP_MINOR = 200_000_000n; // ₦2,000,000

export class SimulatedCrashAfterTransferError extends Error {
  constructor(payoutId: string, ref: string) {
    super(`Simulated process crash after Kora accepted transfer ${ref} for payout ${payoutId}`);
    this.name = 'SimulatedCrashAfterTransferError';
  }
}

export function serializePayout(p: PayoutRequest): PayoutRequestResponseDto {
  return {
    id: p.id,
    flowId: p.flowId,
    payeeId: p.payeeId,
    amountKobo: p.amountKobo.toString(),
    feeKobo: p.feeKobo.toString(),
    purpose: p.purpose,
    proofDocumentIds: p.proofDocumentIds,
    status: p.status,
    sagaState: p.sagaState,
    koraPayoutRef: p.koraPayoutRef,
    idempotencyKey: p.idempotencyKey,
    requestedById: p.requestedById,
    approvedById: p.approvedById,
    cosignedById: p.cosignedById,
    failureReason: p.failureReason,
    scheduledFor: p.scheduledFor ? p.scheduledFor.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
  };
}

export function isDemoCrashHarnessEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.ENABLE_DEMO_CRASH_HARNESS === 'true'
  );
}

@Injectable()
export class PayoutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly ledger: LedgerService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async listFlowPayouts(flowId: string, actorId?: string): Promise<FlowPayoutsOverviewDto> {
    const isTestMode = (process.env.KORA_SECRET_KEY?.trim() ?? '').startsWith('sk_test_');
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Promote any settled-but-pending Kora contributions (sandbox sk_test_ instant credit,
    // instant channels, or T+1 matured live card payments) inside an atomic transaction.
    await this.prisma.$transaction(async (tx) => {
      const pendingRows = await tx.contribution.findMany({
        where: {
          flowId,
          source: ContributionSource.KORA,
          status: ContributionStatus.SUCCESS,
          settlementStatus: SettlementStatus.PENDING_SETTLEMENT,
          ...(isTestMode ? {} : { paidAt: { lte: twentyFourHoursAgo } }),
        },
        select: { id: true, netKobo: true },
      });

      if (pendingRows.length === 0) return;

      const promotedIds = pendingRows.map((r) => r.id);
      const claim = await tx.contribution.updateMany({
        where: {
          id: { in: promotedIds },
          settlementStatus: SettlementStatus.PENDING_SETTLEMENT,
        },
        data: { settlementStatus: SettlementStatus.SETTLED },
      });

      if (claim.count > 0) {
        const incrementMinor = pendingRows.reduce((acc, r) => acc + r.netKobo, 0n);
        if (incrementMinor > 0n) {
          await tx.flow.update({
            where: { id: flowId },
            data: { settledAvailableKobo: { increment: incrementMinor } },
          });
        }
      }
    });

    const [flow, actor] = await Promise.all([
      this.prisma.flow.findUnique({
        where: { id: flowId },
        include: {
          payee: true,
          owner: { select: { kycTier: true } },
          collaborators: { select: { role: true } },
          payoutRequests: { orderBy: { createdAt: 'desc' }, take: 50 },
        },
      }),
      actorId
        ? this.prisma.user.findUnique({
            where: { id: actorId },
            select: { payoutPinHash: true },
          })
        : Promise.resolve(null),
    ]);

    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const pendingSettlement =
      flow.raisedKobo > flow.settledAvailableKobo
        ? flow.raisedKobo - flow.settledAvailableKobo
        : 0n;
    const availableToDisburse =
      flow.settledAvailableKobo > flow.releasedKobo
        ? flow.settledAvailableKobo - flow.releasedKobo
        : 0n;

    return {
      flowId: flow.id,
      flowTitle: flow.title,
      currency: flow.currency,
      raisedKobo: flow.raisedKobo.toString(),
      pendingSettlementKobo: pendingSettlement.toString(),
      settledAvailableKobo: flow.settledAvailableKobo.toString(),
      releasedKobo: flow.releasedKobo.toString(),
      availableToDisburseKobo: availableToDisburse.toString(),
      hasCosigner: flow.collaborators.some((c) => c.role === FlowRole.CO_SIGNER),
      ownerKycTier: flow.owner.kycTier,
      crashHarnessEnabled: isDemoCrashHarnessEnabled(),
      hasPayoutPin: Boolean(actor?.payoutPinHash),
      payoutLockedUntil: flow.payoutLockedUntil ? flow.payoutLockedUntil.toISOString() : null,
      flowDeadlineAt: flow.deadlineAt ? flow.deadlineAt.toISOString() : null,
      payee: flow.payee
        ? {
            id: flow.payee.id,
            flowId: flow.payee.flowId,
            rail: flow.payee.rail,
            countryCode: flow.payee.countryCode,
            currency: flow.payee.currency,
            bankCode: flow.payee.bankCode,
            bankName: flow.payee.bankName,
            accountMasked: flow.payee.accountMasked,
            resolvedName: flow.payee.resolvedName,
            nameMatchStatus: flow.payee.nameMatchStatus,
            verifiedAt: flow.payee.verifiedAt.toISOString(),
          }
        : null,
      payouts: flow.payoutRequests.map(serializePayout),
    };
  }

  /**
   * Pre-flight validation & idempotent PayoutRequest creation:
   * - Requires verified Payee
   * - Enforces KYC Tier limits
   * - Strictly checks settledAvailableKobo (never allows disbursing unsettled card pending funds)
   */
  async requestPayout(
    flowId: string,
    actorId: string,
    dto: RequestPayoutDto,
  ): Promise<PayoutRequestResponseDto> {
    const amountMinor = BigInt(dto.amountKobo);
    if (amountMinor <= 0n) {
      throw new BadRequestException({
        code: 'INVALID_PAYOUT_AMOUNT',
        message: 'Payout amount must be greater than zero.',
      });
    }

    const flow = await this.prisma.flow.findUnique({
      where: { id: flowId },
      include: {
        payee: true,
        owner: { select: { kycTier: true } },
        collaborators: { select: { role: true } },
        payoutRequests: {
          where: {
            status: {
              in: [
                PayoutStatus.REQUESTED,
                PayoutStatus.UNDER_REVIEW,
                PayoutStatus.AWAITING_COSIGN,
                PayoutStatus.APPROVED,
                PayoutStatus.PROCESSING,
              ],
            },
          },
          select: { amountKobo: true },
        },
      },
    });

    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }
    if (flow.status === FlowStatus.DRAFT || flow.status === FlowStatus.UNDER_REVIEW) {
      throw new ConflictException({
        code: 'FLOW_CANNOT_DISBURSE',
        message: 'Draft or under-review Flows cannot request payouts.',
      });
    }
    if (!flow.payee || !flow.payee.verifiedAt) {
      throw new BadRequestException({
        code: 'PAYEE_NOT_VERIFIED',
        message: 'Resolve and verify a destination bank or mobile-money payee before requesting a payout.',
      });
    }

    if (flow.owner.kycTier === KycTier.TIER_0) {
      throw new ForbiddenException({
        code: 'KYC_TIER_INSUFFICIENT',
        message: 'Verify your payee account (Tier 1) or upload ID (Tier 2) before requesting payouts.',
      });
    }

    if (
      flow.owner.kycTier === KycTier.TIER_1 &&
      amountMinor > TIER_1_SINGLE_PAYOUT_CAP_MINOR
    ) {
      throw new ForbiddenException({
        code: 'TIER_1_LIMIT_EXCEEDED',
        message: 'Tier 1 payouts are capped at ₦2,000,000 per release. Complete Tier 2 verification for higher limits.',
      });
    }

    const reservedInFlight = flow.payoutRequests.reduce(
      (acc, p) => acc + p.amountKobo,
      0n,
    );
    const availableSettled =
      flow.settledAvailableKobo > flow.releasedKobo + reservedInFlight
        ? flow.settledAvailableKobo - flow.releasedKobo - reservedInFlight
        : 0n;

    if (amountMinor > availableSettled) {
      throw new ConflictException({
        code: 'INSUFFICIENT_SETTLED_BALANCE',
        message: 'Requested amount exceeds settled available funds (card payments settle next-day T+1).',
      });
    }

    await verifyUserPayoutPinOrThrow(this.prisma, actorId, dto.payoutPin);

    const parsedSchedule = dto.scheduledFor ? new Date(dto.scheduledFor) : null;
    if (parsedSchedule && Number.isNaN(parsedSchedule.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_SCHEDULE_DATE',
        message: 'Provide a valid scheduled payout date and time.',
      });
    }

    const nowMs = Date.now();
    const effectiveSchedule =
      parsedSchedule && parsedSchedule.getTime() > nowMs ? parsedSchedule : null;

    if (flow.payoutLockedUntil && flow.payoutLockedUntil.getTime() > nowMs) {
      const lockDate = flow.payoutLockedUntil;
      if (!effectiveSchedule || effectiveSchedule.getTime() < lockDate.getTime()) {
        throw new ConflictException({
          code: 'PAYOUT_TIME_LOCKED',
          message: `Payouts on this Flow are locked until ${lockDate.toLocaleString()}. Schedule your release for on or after that time, or unlock the schedule first.`,
        });
      }
    }

    const hasCosigner = flow.collaborators.some((c) => c.role === FlowRole.CO_SIGNER);
    // Once payee & KYC Tier 1/2 limits and Transaction PIN pass, flows without a co-signer
    // are immediately APPROVED for organiser execution at any unlocked / scheduled time.
    const initialStatus = hasCosigner
      ? PayoutStatus.AWAITING_COSIGN
      : PayoutStatus.APPROVED;
    const idempotencyKey = `rfp_idem_${randomBytes(12).toString('hex')}`;

    const created = await this.prisma.$transaction(async (tx) => {
      const payout = await tx.payoutRequest.create({
        data: {
          flowId: flow.id,
          payeeId: flow.payee!.id,
          amountKobo: amountMinor,
          purpose: dto.purpose.trim(),
          proofDocumentIds: dto.proofDocumentIds ?? [],
          status: initialStatus,
          idempotencyKey,
          requestedById: actorId,
          scheduledFor: effectiveSchedule,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'PAYOUT_REQUESTED',
          entity: 'PayoutRequest',
          entityId: payout.id,
          after: {
            flowId: flow.id,
            amountKobo: amountMinor.toString(),
            status: initialStatus,
            scheduledFor: effectiveSchedule?.toISOString() ?? null,
          },
        },
      });

      return payout;
    });

    return serializePayout(created);
  }

  async cosignPayout(
    flowId: string,
    payoutId: string,
    cosignerId: string,
  ): Promise<PayoutRequestResponseDto> {
    const payout = await this.prisma.payoutRequest.findFirst({
      where: { id: payoutId, flowId },
    });
    if (!payout) {
      throw new NotFoundException({ code: 'PAYOUT_NOT_FOUND', message: 'Payout request not found.' });
    }
    if (payout.status !== PayoutStatus.AWAITING_COSIGN) {
      throw new ConflictException({
        code: 'INVALID_PAYOUT_STATE',
        message: 'Only payouts awaiting co-signer approval can be co-signed.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          cosignedById: cosignerId,
          status: PayoutStatus.APPROVED,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: cosignerId,
          action: 'PAYOUT_COSIGNED',
          entity: 'PayoutRequest',
          entityId: payout.id,
        },
      });
      return row;
    });

    return serializePayout(updated);
  }

  /**
   * Executes the idempotent Payout Saga:
   * Persist koraPayoutRef + INITIATED BEFORE calling Kora -> check Kora available_balance ->
   * decrypt account -> call POST /merchant/api/v1/transactions/disburse -> TRANSFER_CONFIRMED ->
   * optional dev-only crash simulation -> LedgerService.applyPayoutDebit (COMPLETED / PAID).
   */
  async executePayoutSaga(
    payoutId: string,
    actorId: string,
    actorRole: UserRole,
    simulateCrashAfterTransfer = false,
    expectedFlowId?: string,
    payoutPin?: string,
  ): Promise<PayoutRequestResponseDto> {
    if (simulateCrashAfterTransfer && !isDemoCrashHarnessEnabled()) {
      throw new ForbiddenException({
        code: 'CRASH_HARNESS_DISABLED',
        message: 'Crash simulation harness is only available in non-production with ENABLE_DEMO_CRASH_HARNESS=true.',
      });
    }

    const existing = await this.prisma.payoutRequest.findFirst({
      where: expectedFlowId ? { id: payoutId, flowId: expectedFlowId } : { id: payoutId },
      include: {
        flow: true,
        payee: true,
        requestedBy: { select: { email: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException({ code: 'PAYOUT_NOT_FOUND', message: 'Payout request not found.' });
    }

    if (
      existing.status === PayoutStatus.PAID ||
      existing.sagaState === PayoutSagaState.COMPLETED
    ) {
      return serializePayout(existing);
    }

    if (existing.status === PayoutStatus.AWAITING_COSIGN) {
      throw new ConflictException({
        code: 'COSIGN_REQUIRED',
        message: 'A co-signer must approve this payout before execution.',
      });
    }

    if (
      existing.status === PayoutStatus.REQUESTED &&
      actorRole !== UserRole.ADMIN
    ) {
      // Allow Rive Ops approval in Admin queue; check policy if non-admin tries direct execution of unapproved payout
      throw new ForbiddenException({
        code: 'ADMIN_APPROVAL_REQUIRED',
        message: 'This payout is queued for Rive Ops approval before disbursement.',
      });
    }

    const nowMs = Date.now();
    if (existing.flow.payoutLockedUntil && existing.flow.payoutLockedUntil.getTime() > nowMs) {
      throw new ConflictException({
        code: 'PAYOUT_TIME_LOCKED',
        message: `Payouts on this Flow are locked until ${existing.flow.payoutLockedUntil.toLocaleString()}.`,
      });
    }
    if (existing.scheduledFor && existing.scheduledFor.getTime() > nowMs) {
      throw new ConflictException({
        code: 'PAYOUT_TIME_LOCKED',
        message: `This payout is scheduled for ${existing.scheduledFor.toLocaleString()} and cannot be released early.`,
      });
    }

    if (actorRole !== UserRole.ADMIN) {
      await verifyUserPayoutPinOrThrow(this.prisma, actorId, payoutPin);
    }

    const settledBalance =
      existing.flow.settledAvailableKobo > existing.flow.releasedKobo
        ? existing.flow.settledAvailableKobo - existing.flow.releasedKobo
        : 0n;
    if (existing.amountKobo > settledBalance) {
      throw new ConflictException({
        code: 'INSUFFICIENT_SETTLED_BALANCE',
        message: 'Settled Flow balance is lower than the requested payout amount.',
      });
    }

    // Check Kora live available_balance before initiating disbursement.
    const balances = await this.payments.getMerchantBalances();
    const koraBal = balances[existing.payee.currency.toUpperCase()];
    if (!koraBal || koraBal.availableMinor < existing.amountKobo) {
      throw new ConflictException({
        code: 'KORA_AVAILABLE_BALANCE_LOW',
        message: `Insufficient Kora settled ${existing.payee.currency} balance for disbursement.`,
      });
    }

    // Step 1: Persist koraPayoutRef + INITIATED BEFORE calling Kora disburse.
    const ref =
      existing.koraPayoutRef ??
      `RFP-${existing.id.slice(0, 8).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;

    await this.prisma.payoutRequest.update({
      where: { id: existing.id },
      data: {
        status: PayoutStatus.PROCESSING,
        sagaState: PayoutSagaState.INITIATED,
        koraPayoutRef: ref,
        approvedById: existing.approvedById ?? actorId,
      },
    });

    const encSecret = process.env.PAYEE_ENCRYPTION_KEY ?? '';
    const rawAccountNumber = decryptAccountNumber(
      existing.payee.accountNumberEnc,
      encSecret,
    );
    const apiPublicUrl = (
      process.env.PUBLIC_API_URL ??
      process.env.API_PUBLIC_URL ??
      'http://localhost:4000'
    ).replace(/\/+$/, '');

    // Step 2: Call Kora POST /merchant/api/v1/transactions/disburse.
    let disburseRes;
    try {
      disburseRes = await this.payments.disbursePayout({
        reference: ref,
        amountMinor: existing.amountKobo,
        currency: existing.payee.currency,
        rail: existing.payee.rail,
        bankCode: existing.payee.bankCode,
        accountNumber: rawAccountNumber,
        recipientName: existing.payee.resolvedName,
        recipientEmail: existing.requestedBy.email,
        narration: existing.purpose,
        notificationUrl: `${apiPublicUrl}/webhooks/kora`,
      });
    } catch (err) {
      if (err instanceof DisburseUncertainError) {
        // Leave in PROCESSING / INITIATED so Recovery Job verifies GET /api/v1/transactions/:ref.
        const current = await this.prisma.payoutRequest.findUniqueOrThrow({
          where: { id: existing.id },
        });
        return serializePayout(current);
      }
      if (err instanceof BadRequestException) {
        await this.ledger.compensateFailedPayout({
          payoutId: existing.id,
          reason: err.message,
          actorId,
        });
      }
      throw err;
    }

    // Step 3: Transition sagaState -> TRANSFER_CONFIRMED once Kora accepts transfer.
    await this.prisma.payoutRequest.update({
      where: { id: existing.id },
      data: {
        sagaState: PayoutSagaState.TRANSFER_CONFIRMED,
        feeKobo: disburseRes.feeMinor,
      },
    });

    // Step 4 (Dev-only Crash Simulation): Exit process logic BEFORE Ledger DEBIT write!
    if (simulateCrashAfterTransfer) {
      this.logger.warn('demo_crash_harness_triggered', {
        payoutId: existing.id,
        koraPayoutRef: ref,
        sagaState: PayoutSagaState.TRANSFER_CONFIRMED,
      });
      throw new ServiceUnavailableException({
        code: 'DEMO_SIMULATED_CRASH',
        message: `Simulated crash after Kora accepted transfer ${ref}! Debit ledger NOT written yet — run recovery job to heal.`,
      });
    }

    // Step 5: Complete atomic DEBIT LedgerEntry + Flow.releasedKobo + PAID if Kora returned success.
    if (disburseRes.status === 'success') {
      await this.ledger.applyPayoutDebit({
        payoutId: existing.id,
        koraPayoutRef: ref,
        feeMinor: disburseRes.feeMinor,
        actorId,
      });
    }

    const finalRow = await this.prisma.payoutRequest.findUniqueOrThrow({
      where: { id: existing.id },
    });
    return serializePayout(finalRow);
  }

  async verifyPublicPayout(payoutId: string): Promise<PublicPayoutVerifyDto> {
    const payout = await this.prisma.payoutRequest.findUnique({
      where: { id: payoutId },
      include: {
        flow: { select: { slug: true, title: true, currency: true, status: true } },
        payee: {
          select: { resolvedName: true, accountMasked: true, bankName: true },
        },
      },
    });

    if (!payout || payout.flow.status === FlowStatus.DRAFT) {
      throw new NotFoundException({
        code: 'PAYOUT_NOT_FOUND',
        message: 'Payout statement not found.',
      });
    }

    return {
      payoutId: payout.id,
      flowSlug: payout.flow.slug,
      flowTitle: payout.flow.title,
      currency: payout.flow.currency,
      amountKobo: payout.amountKobo.toString(),
      purpose: payout.purpose,
      status: payout.status,
      koraPayoutRef: payout.koraPayoutRef,
      payeeName: payout.payee.resolvedName,
      payeeMasked: payout.payee.accountMasked,
      payeeBank: payout.payee.bankName,
      paidAt: payout.paidAt ? payout.paidAt.toISOString() : null,
    };
  }
}
