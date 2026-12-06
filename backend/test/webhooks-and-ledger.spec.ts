import { UnauthorizedException } from '@nestjs/common';
import {
  ContributionSource,
  ContributionStatus,
  FeePayer,
  FlowStatus,
  IdentityMode,
  LedgerEntryKind,
  LedgerEntryType,
  MemberStatus,
  Prisma,
  SettlementStatus,
} from '@prisma/client';
import { createHmac } from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBusService } from '../src/common/events/event-bus.service';
import { StructuredLoggerService } from '../src/common/logger/structured-logger.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RedisService } from '../src/common/redis/redis.service';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { PaymentsService } from '../src/modules/payments/payments.service';
import { WebhooksService } from '../src/modules/webhooks/webhooks.service';

interface MockFlowRow {
  id: string;
  slug: string;
  title: string;
  currency: string;
  status: FlowStatus;
  feePayer: FeePayer;
  ledgerVisibility: 'FULL';
  showMessages: boolean;
  raisedKobo: bigint;
  cashRecordedKobo: bigint;
  releasedKobo: bigint;
  settledAvailableKobo: bigint;
  firstPaymentAt: Date | null;
}

interface MockContributionRow {
  id: string;
  flowId: string;
  flowMemberId: string | null;
  reference: string;
  receiptCode: string;
  currency: string;
  paymentCurrency: string;
  fxRateApplied: string | null;
  amountPaidSourceMinor: bigint | null;
  amountKobo: bigint;
  feeKobo: bigint;
  netKobo: bigint;
  source: ContributionSource;
  status: ContributionStatus;
  settlementStatus: SettlementStatus;
  paymentChannel: string | null;
  identityMode: IdentityMode;
  amountHidden: boolean;
  displayName: string;
  contributorEmail: string | null;
  message: string | null;
  koraReference: string | null;
  amountMismatchFlag: boolean;
  paidAt: Date | null;
}

interface MockMemberRow {
  id: string;
  flowId: string;
  name: string;
  shareKobo: bigint | null;
  paidKobo: bigint;
  status: MemberStatus;
}

interface MockLedgerRow {
  id: string;
  type: LedgerEntryType;
  kind: LedgerEntryKind;
  amountKobo: bigint;
  balanceAfterKobo: bigint;
  note?: string;
}

interface InMemoryState {
  flows: Map<string, MockFlowRow>;
  contributions: Map<string, MockContributionRow>;
  members: Map<string, MockMemberRow>;
  ledgerEntries: MockLedgerRow[];
  webhookEvents: Map<string, { id: string; eventId: string }>;
  auditLogs: Record<string, unknown>[];
}

function createMockPrismaHarness(initial: InMemoryState) {
  let txChain: Promise<unknown> = Promise.resolve();

  const makeTxClient = () => ({
    $queryRaw: vi.fn(async () => [{ id: 'locked' }]),
    flow: {
      findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
        const f = initial.flows.get(where.id);
        if (!f) throw new Error('Flow not found');
        return { ...f };
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const f = initial.flows.get(where.id);
        return f ? { ...f } : null;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockFlowRow> }) => {
          const f = initial.flows.get(where.id);
          if (!f) throw new Error('Flow missing');
          Object.assign(f, data);
          return { ...f };
        },
      ),
    },
    contribution: {
      findUnique: vi.fn(async ({ where }: { where: { reference?: string } }) => {
        for (const c of initial.contributions.values()) {
          if (where.reference && c.reference === where.reference) return { ...c };
        }
        return null;
      }),
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: {
            id?: string;
            flowId?: string;
            OR?: Array<{ reference?: { in: string[] }; koraReference?: { in: string[] } }>;
          };
        }) => {
          const ors = where.OR ?? [];
          for (const c of initial.contributions.values()) {
            for (const cond of ors) {
              if (cond.reference?.in?.includes(c.reference)) return { ...c };
              if (c.koraReference && cond.koraReference?.in?.includes(c.koraReference)) {
                return { ...c };
              }
            }
            if (where.id && where.flowId && c.id === where.id && c.flowId === where.flowId) {
              return { ...c };
            }
          }
          return null;
        },
      ),
      create: vi.fn(async ({ data }: { data: Omit<MockContributionRow, 'id'> }) => {
        const created: MockContributionRow = {
          id: `contrib-${initial.contributions.size + 1}`,
          ...data,
        };
        initial.contributions.set(created.id, created);
        return { ...created };
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<MockContributionRow>;
        }) => {
          const existing = initial.contributions.get(where.id);
          if (!existing) throw new Error('Contribution missing');
          Object.assign(existing, data);
          return { ...existing };
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: {
            id?: string;
            status?: { not?: ContributionStatus; in?: ContributionStatus[] };
          };
          data: Partial<MockContributionRow>;
        }) => {
          let count = 0;
          for (const c of initial.contributions.values()) {
            const matchesId = !where.id || c.id === where.id;
            const matchesNotStatus = !where.status?.not || c.status !== where.status.not;
            const matchesInStatus = !where.status?.in || where.status.in.includes(c.status);
            if (matchesId && matchesNotStatus && matchesInStatus) {
              Object.assign(c, data);
              count++;
            }
          }
          return { count };
        },
      ),
    },
    flowMember: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const m = initial.members.get(where.id);
        return m ? { ...m } : null;
      }),
      findFirst: vi.fn(async ({ where }: { where: { id: string; flowId: string } }) => {
        const m = initial.members.get(where.id);
        if (m && m.flowId === where.flowId) return { ...m };
        return null;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockMemberRow> }) => {
          const m = initial.members.get(where.id);
          if (!m) throw new Error('Member missing');
          Object.assign(m, data);
          return { ...m };
        },
      ),
    },
    webhookEvent: {
      create: vi.fn(async ({ data }: { data: { provider: string; eventId: string } }) => {
        if (initial.webhookEvents.has(data.eventId)) {
          throw new Prisma.PrismaClientKnownRequestError('Duplicate eventId', {
            code: 'P2002',
            clientVersion: '6.19.3',
          });
        }
        const ev = { id: `we-${initial.webhookEvents.size + 1}`, eventId: data.eventId };
        initial.webhookEvents.set(data.eventId, ev);
        return ev;
      }),
    },
    ledgerEntry: {
      create: vi.fn(async ({ data }: { data: Omit<MockLedgerRow, 'id'> }) => {
        const entry: MockLedgerRow = { id: `le-${initial.ledgerEntries.length + 1}`, ...data };
        initial.ledgerEntries.push(entry);
        return entry;
      }),
    },
    auditLog: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `al-${initial.auditLogs.length + 1}`, ...data };
        initial.auditLogs.push(row);
        return row;
      }),
    },
  });

  const webhookFindUnique = vi.fn(async ({ where }: { where: { eventId: string } }) => {
    return initial.webhookEvents.get(where.eventId) ?? null;
  });

  const transactionFn = vi.fn(<T>(fn: (tx: ReturnType<typeof makeTxClient>) => Promise<T>) => {
    const run = txChain.then(async () => fn(makeTxClient()));
    txChain = run.catch(() => undefined);
    return run;
  });

  return {
    prisma: {
      webhookEvent: { findUnique: webhookFindUnique },
      $transaction: transactionFn,
    } as unknown as PrismaService,
    spies: {
      webhookFindUnique,
      transactionFn,
    },
  };
}

function signKoraData(data: Record<string, unknown>, secret: string): string {
  return createHmac('sha256', secret).update(JSON.stringify(data)).digest('hex');
}

describe('Phase 3A Webhooks & Atomic Ledger Correctness', () => {
  const SECRET = 'sk_test_phase3a_secret_key';
  let state: InMemoryState;
  let prisma: PrismaService;
  let spies: ReturnType<typeof createMockPrismaHarness>['spies'];
  let getRedisClientSpy: ReturnType<typeof vi.fn>;
  let redis: RedisService;
  let payments: PaymentsService;
  let eventBus: EventBusService;
  let ledger: LedgerService;
  let notifications: NotificationsService;
  let webhooks: WebhooksService;
  let logger: StructuredLoggerService;

  beforeEach(() => {
    process.env.KORA_SECRET_KEY = SECRET;
    delete process.env.KORA_WEBHOOK_SECRET;

    state = {
      flows: new Map([
        [
          'flow-1',
          {
            id: 'flow-1',
            slug: 'school-split-1234',
            title: 'SS3 Term Fees',
            currency: 'NGN',
            status: FlowStatus.ACTIVE,
            feePayer: FeePayer.CONTRIBUTOR,
            ledgerVisibility: 'FULL',
            showMessages: true,
            raisedKobo: 0n,
            cashRecordedKobo: 0n,
            releasedKobo: 0n,
            settledAvailableKobo: 0n,
            firstPaymentAt: null,
          },
        ],
      ]),
      contributions: new Map([
        [
          'contrib-1',
          {
            id: 'contrib-1',
            flowId: 'flow-1',
            flowMemberId: 'mem-1',
            reference: 'RF-TEST1000',
            receiptCode: 'RVR-ABC123',
            currency: 'NGN',
            paymentCurrency: 'NGN',
            fxRateApplied: null,
            amountPaidSourceMinor: null,
            amountKobo: 1_000_000n,
            feeKobo: 30_000n,
            netKobo: 1_000_000n,
            source: ContributionSource.KORA,
            status: ContributionStatus.INITIATED,
            settlementStatus: SettlementStatus.PENDING_SETTLEMENT,
            paymentChannel: null,
            identityMode: IdentityMode.PUBLIC_NAME,
            amountHidden: false,
            displayName: 'Tunde Adeyemi',
            contributorEmail: 'tunde@example.com',
            message: 'Paid in full!',
            koraReference: null,
            amountMismatchFlag: false,
            paidAt: null,
          },
        ],
      ]),
      members: new Map([
        [
          'mem-1',
          {
            id: 'mem-1',
            flowId: 'flow-1',
            name: 'Tunde Adeyemi',
            shareKobo: 1_000_000n,
            paidKobo: 0n,
            status: MemberStatus.OWING,
          },
        ],
      ]),
      ledgerEntries: [],
      webhookEvents: new Map(),
      auditLogs: [],
    };

    const harness = createMockPrismaHarness(state);
    prisma = harness.prisma;
    spies = harness.spies;
    getRedisClientSpy = vi.fn(() => null);
    redis = { getClient: getRedisClientSpy } as unknown as RedisService;
    logger = new StructuredLoggerService();
    eventBus = new EventBusService();
    payments = new PaymentsService(logger);
    ledger = new LedgerService(prisma, eventBus, logger);
    notifications = {
      enqueueContributionReceipt: vi.fn(async () => undefined),
    } as unknown as NotificationsService;
    webhooks = new WebhooksService(payments, ledger, notifications, prisma, redis, logger);
  });

  it('rejects invalid x-korapay-signature with 401 BEFORE any DB, Redis, or Kora API call', async () => {
    const verifyChargeSpy = vi.spyOn(payments, 'verifyCharge');
    const payload = {
      event: 'charge.success',
      data: {
        reference: 'RF-TEST1000',
        amount: 10000,
        currency: 'NGN',
        status: 'success',
      },
    };

    await expect(
      webhooks.handleKoraWebhook('deadbeef_wrong_signature', payload),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(
      webhooks.handleKoraWebhook(undefined, payload),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(getRedisClientSpy).not.toHaveBeenCalled();
    expect(spies.webhookFindUnique).not.toHaveBeenCalled();
    expect(spies.transactionFn).not.toHaveBeenCalled();
    expect(verifyChargeSpy).not.toHaveBeenCalled();
  });

  it('processes concurrent identical webhooks (Promise.all) cleanly and creates LedgerEntry EXACTLY ONCE', async () => {
    const data = {
      reference: 'KPY-C-XYZ999',
      payment_reference: 'RF-TEST1000',
      amount: 10000,
      currency: 'NGN',
      status: 'success',
      payment_method: 'bank_transfer',
    };
    const sig = signKoraData(data, SECRET);

    vi.spyOn(payments, 'verifyCharge').mockResolvedValue({
      reference: 'KPY-C-XYZ999',
      status: 'success',
      currency: 'NGN',
      amountMinor: 1_000_000n,
      amountPaidMinor: 1_000_000n,
      amountAcceptedMinor: 1_000_000n,
      feeMinor: 15_000n,
      settlementAmountMinor: null,
      settlementCurrency: null,
      paymentMethod: 'bank_transfer',
      paymentEvent: null,
      raw: {},
    });

    const emitted: unknown[] = [];
    const sub = eventBus.subscribeFlowStream('school-split-1234', 60_000).subscribe((ev) => {
      emitted.push(ev);
    });

    const [res1, res2, res3] = await Promise.all([
      webhooks.handleKoraWebhook(sig, { event: 'charge.success', data }),
      webhooks.handleKoraWebhook(sig, { event: 'charge.success', data }),
      webhooks.handleKoraWebhook(sig, { event: 'charge.success', data }),
    ]);

    sub.unsubscribe();

    const duplicates = [res1, res2, res3].filter((r) => r.duplicate).length;
    const fresh = [res1, res2, res3].filter((r) => !r.duplicate).length;

    expect(fresh).toBe(1);
    expect(duplicates).toBe(2);
    expect(state.ledgerEntries).toHaveLength(1);
    expect(state.ledgerEntries[0]).toMatchObject({
      type: LedgerEntryType.CREDIT,
      kind: LedgerEntryKind.CONTRIBUTION,
      amountKobo: 1_000_000n,
      balanceAfterKobo: 1_000_000n,
    });

    const flow = state.flows.get('flow-1');
    expect(flow?.raisedKobo).toBe(1_000_000n);
    expect(flow?.settledAvailableKobo).toBe(1_000_000n);
    expect(state.members.get('mem-1')?.status).toBe(MemberStatus.CLEARED);
    expect(emitted).toHaveLength(1);
    expect(notifications.enqueueContributionReceipt).toHaveBeenCalledTimes(1);
  });

  it('trusts GET /charges/:reference amount_accepted over webhook body.data.amount and sets amountMismatchFlag', async () => {
    const data = {
      reference: 'RF-TEST1000',
      amount: 10000,
      currency: 'NGN',
      status: 'success',
      payment_method: 'card',
    };
    const sig = signKoraData(data, SECRET);

    vi.spyOn(payments, 'verifyCharge').mockResolvedValue({
      reference: 'RF-TEST1000',
      status: 'success',
      currency: 'NGN',
      amountMinor: 1_000_000n,
      amountPaidMinor: 2_500_000n,
      amountAcceptedMinor: 2_500_000n,
      feeMinor: 37_500n,
      settlementAmountMinor: null,
      settlementCurrency: null,
      paymentMethod: 'card',
      paymentEvent: 'overpayment',
      raw: {},
    });

    await webhooks.handleKoraWebhook(sig, { event: 'charge.success', data });

    const contrib = state.contributions.get('contrib-1');
    const flow = state.flows.get('flow-1');

    expect(contrib?.amountKobo).toBe(2_500_000n);
    expect(contrib?.amountMismatchFlag).toBe(true);
    expect(contrib?.settlementStatus).toBe(SettlementStatus.PENDING_SETTLEMENT);
    expect(flow?.raisedKobo).toBe(2_500_000n);
    expect(flow?.settledAvailableKobo).toBe(0n);
    expect(state.members.get('mem-1')?.status).toBe(MemberStatus.OVERPAID);
  });

  it('credits in-flight Kora payments accurately even after Flow becomes PAUSED or CLOSED', async () => {
    const flow = state.flows.get('flow-1');
    if (flow) flow.status = FlowStatus.CLOSED;

    const data = {
      reference: 'RF-TEST1000',
      amount: 10000,
      currency: 'NGN',
      status: 'success',
    };
    const sig = signKoraData(data, SECRET);

    vi.spyOn(payments, 'verifyCharge').mockResolvedValue({
      reference: 'RF-TEST1000',
      status: 'success',
      currency: 'NGN',
      amountMinor: 1_000_000n,
      amountPaidMinor: 1_000_000n,
      amountAcceptedMinor: 1_000_000n,
      feeMinor: 15_000n,
      settlementAmountMinor: null,
      settlementCurrency: null,
      paymentMethod: 'bank_transfer',
      paymentEvent: null,
      raw: {},
    });

    const ack = await webhooks.handleKoraWebhook(sig, { event: 'charge.success', data });
    expect(ack).toEqual({ received: true, duplicate: false, event: 'charge.success' });
    expect(state.flows.get('flow-1')?.raisedKobo).toBe(1_000_000n);
    expect(state.ledgerEntries).toHaveLength(1);
  });

  it('records offline cash cleanly without inflating settledAvailableKobo and reverses via immutable ADJUSTMENT', async () => {
    const rec = await ledger.recordCashContribution('flow-1', 'user-org', {
      amountKobo: '500000',
      displayName: 'Uncle Wale',
      note: 'Envelope at event',
      flowMemberId: 'mem-1',
    });

    expect(rec.cashRecordedKobo).toBe('500000');
    const flow = state.flows.get('flow-1');
    expect(flow?.cashRecordedKobo).toBe(500_000n);
    expect(flow?.raisedKobo).toBe(0n);
    expect(flow?.settledAvailableKobo).toBe(0n);
    expect(state.ledgerEntries).toHaveLength(1);
    expect(state.ledgerEntries[0].kind).toBe(LedgerEntryKind.CASH_RECORDED);

    const rev = await ledger.reverseCashContribution(
      'flow-1',
      rec.contributionId,
      'user-org',
      'Duplicate cash envelope',
    );
    expect(rev.cashRecordedKobo).toBe('0');
    expect(state.ledgerEntries).toHaveLength(2);
    expect(state.ledgerEntries[1]).toMatchObject({
      type: LedgerEntryType.DEBIT,
      kind: LedgerEntryKind.ADJUSTMENT,
      amountKobo: 500_000n,
      balanceAfterKobo: 0n,
      note: 'Duplicate cash envelope',
    });
    expect(state.auditLogs).toHaveLength(2);
  });
});
