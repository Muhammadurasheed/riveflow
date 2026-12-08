import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  FlowStatus,
  KycTier,
  LedgerEntryKind,
  LedgerEntryType,
  PayeeRail,
  PayoutSagaState,
  PayoutStatus,
  UserRole,
} from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encryptAccountNumber } from '../src/common/crypto/account-cipher';
import { hashPayoutPin } from '../src/common/crypto/pin-hash';
import { EventBusService } from '../src/common/events/event-bus.service';
import { StructuredLoggerService } from '../src/common/logger/structured-logger.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { QueueService } from '../src/common/queue/queue.service';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { DisburseUncertainError, PaymentsService } from '../src/modules/payments/payments.service';
import { PayoutsRecoveryService } from '../src/modules/payouts/payouts.recovery';
import { PayoutsService } from '../src/modules/payouts/payouts.service';

describe('Phase 6 Payout Saga, Settlement Checks & Crash Recovery', () => {
  const SECRET = 'sk_test_payout_saga_key';
  const ENC_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.KORA_SECRET_KEY = SECRET;
    process.env.PAYEE_ENCRYPTION_KEY = ENC_KEY;
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_DEMO_CRASH_HARNESS = 'true';
  });

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  function buildHarness(options?: {
    hasPin?: boolean;
    payoutLockedUntil?: Date | null;
  }) {
    const userState = {
      id: 'owner-1',
      payoutPinHash: options?.hasPin === false ? null : hashPayoutPin('2580'),
      payoutPinFailedAttempts: 0,
      payoutPinLockedUntil: null as Date | null,
    };

    const flowState = {
      id: 'flow-pay-1',
      slug: 'hospital-bill-1',
      title: 'Hospital Surgery',
      currency: 'NGN',
      status: FlowStatus.ACTIVE,
      raisedKobo: 2_000_000n, // ₦20,000 total
      cashRecordedKobo: 0n,
      releasedKobo: 0n,
      settledAvailableKobo: 1_000_000n, // only ₦10,000 settled (other ₦10,000 pending T+1 card!)
      deadlineAt: null as Date | null,
      payoutLockedUntil: options?.payoutLockedUntil ?? null,
      owner: { kycTier: KycTier.TIER_1 },
      collaborators: [],
      payee: {
        id: 'payee-1',
        rail: PayeeRail.BANK_ACCOUNT,
        countryCode: 'NG',
        currency: 'NGN',
        bankCode: '058',
        bankName: 'GTBank',
        accountNumberEnc: encryptAccountNumber('0123456789', ENC_KEY),
        accountMasked: '••••6789',
        resolvedName: 'LUTH FINANCE OFFICE',
        nameMatchStatus: 'THIRD_PARTY',
        verifiedAt: new Date(),
      },
    };

    const payouts = new Map<string, Record<string, unknown>>();
    const ledgerEntries: Array<Record<string, unknown>> = [];
    const auditLogs: Array<Record<string, unknown>> = [];

    const makeTx = () => ({
      $queryRaw: vi.fn(async () => [{ id: flowState.id }]),
      flow: {
        findUniqueOrThrow: vi.fn(async () => ({ ...flowState })),
        update: vi.fn(async ({ data }: { data: Partial<typeof flowState> }) => {
          Object.assign(flowState, data);
          return { ...flowState };
        }),
      },
      payoutRequest: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `payout-${payouts.size + 1}`,
            feeKobo: 0n,
            sagaState: null,
            koraPayoutRef: null,
            approvedById: null,
            cosignedById: null,
            failureReason: null,
            scheduledFor: null,
            paidAt: null,
            createdAt: new Date(),
            ...data,
          };
          payouts.set(row.id, row);
          return row;
        }),
        findFirst: vi.fn(async ({ where }: { where: { id?: string; koraPayoutRef?: string } }) => {
          for (const p of payouts.values()) {
            if (where.id && p.id === where.id) return { ...p };
            if (where.koraPayoutRef && p.koraPayoutRef === where.koraPayoutRef) return { ...p };
          }
          return null;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = payouts.get(where.id)!;
          Object.assign(row, data);
          return { ...row };
        }),
      },
      ledgerEntry: {
        findFirst: vi.fn(async ({ where }: { where: { payoutId?: string; kind?: LedgerEntryKind } }) =>
          ledgerEntries.find((l) => l.payoutId === where.payoutId && l.kind === where.kind) ?? null,
        ),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const row = { id: `le-${ledgerEntries.length + 1}`, ...data };
          ledgerEntries.push(row);
          return row;
        }),
      },
      auditLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          auditLogs.push(data);
          return data;
        }),
      },
    });

    const prisma = {
      user: {
        findUnique: vi.fn(async () => ({ ...userState })),
        update: vi.fn(async ({ data }: { data: Partial<typeof userState> }) => {
          Object.assign(userState, data);
          return { ...userState };
        }),
      },
      auditLog: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          auditLogs.push(data);
          return data;
        }),
      },
      flow: {
        findUnique: vi.fn(async () => ({
          ...flowState,
          payoutRequests: Array.from(payouts.values()).filter((p) =>
            ['REQUESTED', 'UNDER_REVIEW', 'AWAITING_COSIGN', 'APPROVED', 'PROCESSING'].includes(
              String(p.status),
            ),
          ),
        })),
      },
      payoutRequest: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          const p = payouts.get(where.id);
          return p ? { ...p, flow: flowState, payee: flowState.payee, requestedBy: { email: 'org@riveflow.live' } } : null;
        }),
        findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => ({
          ...payouts.get(where.id)!,
        })),
        findFirst: vi.fn(async ({ where }: { where: { id?: string; flowId?: string } }) => {
          const p = where.id ? payouts.get(where.id) : undefined;
          if (!p) return null;
          if (where.flowId && p.flowId !== where.flowId) return null;
          return { ...p, flow: flowState, payee: flowState.payee, requestedBy: { email: 'org@riveflow.live' } };
        }),
        findMany: vi.fn(async () =>
          Array.from(payouts.values()).filter(
            (p) =>
              p.status === PayoutStatus.PROCESSING ||
              ['INITIATED', 'TRANSFER_CONFIRMED', 'LEDGER_UPDATED', 'COMPENSATING'].includes(
                String(p.sagaState),
              ),
          ),
        ),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = payouts.get(where.id)!;
          Object.assign(row, data);
          return { ...row };
        }),
      },
      $transaction: vi.fn(async (fn: (tx: ReturnType<typeof makeTx>) => Promise<unknown>) =>
        fn(makeTx()),
      ),
    } as unknown as PrismaService;

    const logger = new StructuredLoggerService();
    const payments = new PaymentsService(logger);
    const ledger = new LedgerService(prisma, new EventBusService(), logger);
    const payoutsService = new PayoutsService(prisma, payments, ledger, logger);
    const recovery = new PayoutsRecoveryService(
      prisma,
      { getClient: () => null } as unknown as QueueService,
      payments,
      ledger,
      logger,
    );

    return { userState, flowState, payouts, ledgerEntries, payments, payoutsService, recovery };
  }

  it('blocks payouts exceeding settledAvailableKobo (e.g. unsettled pending T+1 card funds)', async () => {
    const { payoutsService } = buildHarness();

    await expect(
      payoutsService.requestPayout('flow-pay-1', 'owner-1', {
        amountKobo: '1500000', // ₦15k requested when only ₦10k settled (₦10k card still pending)
        purpose: 'Theatre fee',
        payoutPin: '2580',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('enforces Payout PIN setup, rejects invalid PINs with lockout, and blocks time-locked payouts', async () => {
    // 1. User without a PIN set cannot request payouts
    const unsetHarness = buildHarness({ hasPin: false });
    await expect(
      unsetHarness.payoutsService.requestPayout('flow-pay-1', 'owner-1', {
        amountKobo: '500000',
        purpose: 'Ward drugs',
        payoutPin: '2580',
      }),
    ).rejects.toMatchObject({ response: { code: 'PAYOUT_PIN_NOT_SET' } });

    // 2. Five wrong PIN attempts trigger lockout
    const lockHarness = buildHarness({ hasPin: true });
    for (let i = 0; i < 4; i++) {
      await expect(
        lockHarness.payoutsService.requestPayout('flow-pay-1', 'owner-1', {
          amountKobo: '500000',
          purpose: 'Ward drugs',
          payoutPin: '0000',
        }),
      ).rejects.toMatchObject({ response: { code: 'INVALID_PAYOUT_PIN' } });
    }
    await expect(
      lockHarness.payoutsService.requestPayout('flow-pay-1', 'owner-1', {
        amountKobo: '500000',
        purpose: 'Ward drugs',
        payoutPin: '0000',
      }),
    ).rejects.toMatchObject({ response: { code: 'PAYOUT_PIN_LOCKED' } });

    // 3. Flow payout lock blocks immediate release until scheduled on/after unlock
    const futureLock = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const scheduleHarness = buildHarness({ hasPin: true, payoutLockedUntil: futureLock });
    await expect(
      scheduleHarness.payoutsService.requestPayout('flow-pay-1', 'owner-1', {
        amountKobo: '500000',
        purpose: 'Early withdrawal test',
        payoutPin: '2580',
      }),
    ).rejects.toMatchObject({ response: { code: 'PAYOUT_TIME_LOCKED' } });

    const scheduledReq = await scheduleHarness.payoutsService.requestPayout('flow-pay-1', 'owner-1', {
      amountKobo: '500000',
      purpose: 'Scheduled release test',
      payoutPin: '2580',
      scheduledFor: futureLock.toISOString(),
    });
    expect(scheduledReq.scheduledFor).toBe(futureLock.toISOString());
    await expect(
      scheduleHarness.payoutsService.executePayoutSaga(scheduledReq.id, 'admin-1', UserRole.ADMIN),
    ).rejects.toMatchObject({ response: { code: 'PAYOUT_TIME_LOCKED' } });
  });

  it('rejects crash simulation flag when disabled or in production', async () => {
    const { payoutsService } = buildHarness();
    const created = await payoutsService.requestPayout('flow-pay-1', 'owner-1', {
      amountKobo: '800000',
      purpose: 'Deposit payment',
      payoutPin: '2580',
    });

    process.env.NODE_ENV = 'production';
    await expect(
      payoutsService.executePayoutSaga(created.id, 'admin-1', UserRole.ADMIN, true),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('simulates crash after Kora transfer BEFORE ledger write, then recovers cleanly and idempotently', async () => {
    const { flowState, payouts, ledgerEntries, payments, payoutsService, recovery } =
      buildHarness();

    const req = await payoutsService.requestPayout('flow-pay-1', 'owner-1', {
      amountKobo: '1000000', // ₦10,000 settled available
      purpose: 'Surgeon advance deposit',
      payoutPin: '2580',
    });

    vi.spyOn(payments, 'getMerchantBalances').mockResolvedValue({
      NGN: { availableMinor: 5_000_000n, pendingMinor: 1_000_000n },
    });
    vi.spyOn(payments, 'disbursePayout').mockResolvedValue({
      reference: 'RFP-CRASH-DEMO',
      status: 'success',
      feeMinor: 5_000n,
      raw: {},
    });

    // 1. Trigger simulated crash right AFTER Kora accepted transfer, BEFORE DEBIT ledger write
    await expect(
      payoutsService.executePayoutSaga(req.id, 'admin-1', UserRole.ADMIN, true),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    const midCrash = payouts.get(req.id)!;
    expect(midCrash.sagaState).toBe(PayoutSagaState.TRANSFER_CONFIRMED);
    expect(midCrash.status).toBe(PayoutStatus.PROCESSING);
    expect(midCrash.koraPayoutRef).toBeTruthy();
    expect(ledgerEntries).toHaveLength(0); // Ledger NOT written yet!
    expect(flowState.releasedKobo).toBe(0n);

    // 2. Recovery job wakes up -> queries GET /api/v1/transactions/:ref -> completes DEBIT once
    const verifySpy = vi.spyOn(payments, 'verifyPayout').mockResolvedValue({
      reference: String(midCrash.koraPayoutRef),
      status: 'success',
      amountMinor: 1_000_000n,
      feeMinor: 5_000n,
      currency: 'NGN',
      message: 'Payout successful',
      traceId: 'trace-kora-123',
    });

    const firstRecovery = await recovery.recoverPendingPayoutsOnce();
    expect(firstRecovery).toEqual({
      scanned: 1,
      completed: 1,
      compensated: 0,
      stillProcessing: 0,
    });
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0]).toMatchObject({
      type: LedgerEntryType.DEBIT,
      kind: LedgerEntryKind.PAYOUT,
      amountKobo: 1_000_000n,
      balanceAfterKobo: 1_000_000n, // 2M raised - 1M released
    });
    expect(flowState.releasedKobo).toBe(1_000_000n);
    expect(payouts.get(req.id)!.status).toBe(PayoutStatus.PAID);
    expect(payouts.get(req.id)!.sagaState).toBe(PayoutSagaState.COMPLETED);

    // 3. Re-running recovery job must be a strict no-op (never double-debits!)
    const secondRecovery = await recovery.recoverPendingPayoutsOnce();
    expect(secondRecovery).toEqual({
      scanned: 0,
      completed: 0,
      compensated: 0,
      stillProcessing: 0,
    });
    expect(verifySpy).toHaveBeenCalledTimes(1);
    expect(ledgerEntries).toHaveLength(1);
  });

  it('keeps payout in PROCESSING/INITIATED when Kora disburse returns 5xx/timeout instead of falsely failing', async () => {
    const { payouts, ledgerEntries, payments, payoutsService } = buildHarness();

    const req = await payoutsService.requestPayout('flow-pay-1', 'owner-1', {
      amountKobo: '500000',
      purpose: 'Lab tests payment',
      payoutPin: '2580',
    });

    vi.spyOn(payments, 'getMerchantBalances').mockResolvedValue({
      NGN: { availableMinor: 5_000_000n, pendingMinor: 0n },
    });
    vi.spyOn(payments, 'disbursePayout').mockRejectedValue(
      new DisburseUncertainError('Gateway timeout'),
    );

    const out = await payoutsService.executePayoutSaga(req.id, 'admin-1', UserRole.ADMIN, false);
    expect(out.status).toBe(PayoutStatus.PROCESSING);
    expect(out.sagaState).toBe(PayoutSagaState.INITIATED);
    expect(out.koraPayoutRef).toBeTruthy();
    expect(payouts.get(req.id)!.status).toBe(PayoutStatus.PROCESSING);
    expect(ledgerEntries).toHaveLength(0);
  });
});
