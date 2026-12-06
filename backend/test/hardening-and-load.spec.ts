import {
  ContributionSource,
  ContributionStatus,
  DeadlinePolicy,
  FeePayer,
  FlowCategory,
  FlowStatus,
  FlowType,
  IdentityMode,
  KycTier,
  LedgerEntryKind,
  LedgerEntryType,
  LedgerVisibility,
  OverTargetPolicy,
  PayeeKind,
  PayeeRail,
  Prisma,
  ReportStatus,
  SettlementStatus,
} from '@prisma/client';
import { createHmac } from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import { EventBusService } from '../src/common/events/event-bus.service';
import { StructuredLoggerService } from '../src/common/logger/structured-logger.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { effectiveVisibility } from '../src/common/privacy/effective-visibility';
import { RedisService } from '../src/common/redis/redis.service';
import { ContributionsService } from '../src/modules/contributions/contributions.service';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { PaymentsService } from '../src/modules/payments/payments.service';
import {
  AUTO_FREEZE_REPORT_THRESHOLD,
  ReportsService,
} from '../src/modules/reports/reports.service';
import { WebhooksService } from '../src/modules/webhooks/webhooks.service';

function signKoraData(data: Record<string, unknown>, secret: string): string {
  return createHmac('sha256', secret).update(JSON.stringify(data)).digest('hex');
}

describe('Phase 7 Hardening, Abuse Auto-Freeze, Privacy Matrix & Load Benchmarks', () => {
  it('verifies complete effectiveVisibility matrix with zero email or ANON_TO_ALL leaks', () => {
    const sample = {
      displayName: 'Toluwanimi Balogun',
      contributorEmail: 'tolu@private.ng',
      amountKobo: 1_250_000n,
      message: 'Happy graduation!',
    };

    for (const ledgerVisibility of Object.values(LedgerVisibility)) {
      for (const identityMode of Object.values(IdentityMode)) {
        for (const amountHidden of [false, true]) {
          for (const showMessages of [false, true]) {
            const pub = effectiveVisibility(
              { ledgerVisibility, showMessages },
              { ...sample, identityMode, amountHidden },
              'PUBLIC',
            );
            expect(pub.email).toBeNull();
            if (
              identityMode === IdentityMode.ANON_TO_ALL ||
              identityMode === IdentityMode.ANON_TO_PUBLIC ||
              ledgerVisibility === LedgerVisibility.AMOUNTS_ONLY ||
              ledgerVisibility === LedgerVisibility.TOTALS_ONLY
            ) {
              expect(pub.displayName).toBe('Anonymous');
              expect(pub.isAnonymous).toBe(true);
            }
            if (
              amountHidden ||
              ledgerVisibility === LedgerVisibility.NAMES_ONLY ||
              ledgerVisibility === LedgerVisibility.TOTALS_ONLY
            ) {
              expect(pub.amountKobo).toBeNull();
              expect(pub.amountHidden).toBe(true);
            }
            if (!showMessages || ledgerVisibility === LedgerVisibility.TOTALS_ONLY) {
              expect(pub.message).toBeNull();
            }

            const org = effectiveVisibility(
              { ledgerVisibility, showMessages },
              { ...sample, identityMode, amountHidden },
              'ORGANISER',
            );
            if (identityMode === IdentityMode.ANON_TO_ALL) {
              expect(org.displayName).toBe('Anonymous');
              expect(org.email).toBeNull();
              expect(org.isAnonymous).toBe(true);
            } else {
              expect(org.displayName).toBe('Toluwanimi Balogun');
              expect(org.email).toBe('tolu@private.ng');
            }
            expect(org.amountKobo).toBe('1250000');
          }
        }
      }
    }
  });

  it('auto-freezes an ACTIVE flow to UNDER_REVIEW after 3 distinct reporter IPs (ignoring repeat IPs)', async () => {
    const flowRow = {
      id: 'flow-report-1',
      slug: 'urgent-medical-aid-9991',
      status: FlowStatus.ACTIVE as FlowStatus,
      raisedKobo: 500_000n,
      cashRecordedKobo: 0n,
    };
    const reports: Array<{ id: string; flowId: string; reporterIpHash: string; status: ReportStatus }> =
      [];
    const auditLogs: Array<{ action: string; entity: string; entityId: string }> = [];

    const prisma = {
      flow: {
        findUnique: vi.fn(async ({ where }: { where: { slug: string } }) =>
          where.slug === flowRow.slug ? { ...flowRow } : null,
        ),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          report: {
            create: vi.fn(
              async ({
                data,
              }: {
                data: { flowId: string; reporterIpHash: string; status: ReportStatus };
              }) => {
                const created = {
                  id: `rep-${reports.length + 1}`,
                  flowId: data.flowId,
                  reporterIpHash: data.reporterIpHash,
                  status: data.status,
                };
                reports.push(created);
                return created;
              },
            ),
            findMany: vi.fn(
              async ({ where }: { where: { flowId: string; status: ReportStatus } }) => {
                const seen = new Set<string>();
                return reports
                  .filter((r) => r.flowId === where.flowId && r.status === where.status)
                  .filter((r) => {
                    if (seen.has(r.reporterIpHash)) return false;
                    seen.add(r.reporterIpHash);
                    return true;
                  })
                  .map((r) => ({ reporterIpHash: r.reporterIpHash }));
              },
            ),
          },
          flow: {
            update: vi.fn(async ({ data }: { data: { status: FlowStatus } }) => {
              flowRow.status = data.status;
              return { ...flowRow };
            }),
          },
          auditLog: {
            create: vi.fn(async ({ data }: { data: { action: string; entity: string; entityId: string } }) => {
              auditLogs.push(data);
              return data;
            }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const eventBus = new EventBusService();
    const emitSpy = vi.spyOn(eventBus, 'emitFlowEvent');
    const reportsService = new ReportsService(prisma, eventBus, new StructuredLoggerService());

    expect(AUTO_FREEZE_REPORT_THRESHOLD).toBe(3);

    // 2 reports from same IP + 1 from second IP => only 2 distinct reporters => NOT frozen
    const r1 = await reportsService.submitPublicReport(
      flowRow.slug,
      { reason: 'Suspicious flow', details: 'Testing first independent report payload.' },
      '102.89.1.1',
    );
    const r1Dup = await reportsService.submitPublicReport(
      flowRow.slug,
      { reason: 'Suspicious flow', details: 'Duplicate submission from same IP address.' },
      '102.89.1.1',
    );
    const r2 = await reportsService.submitPublicReport(
      flowRow.slug,
      { reason: 'Mismatched payee', details: 'Second distinct reporter IP checking payee.' },
      '102.89.1.2',
    );

    expect(r1.flowFrozen).toBe(false);
    expect(r1Dup.flowFrozen).toBe(false);
    expect(r2.flowFrozen).toBe(false);
    expect(flowRow.status).toBe(FlowStatus.ACTIVE);

    // 3rd distinct IP triggers auto-freeze -> UNDER_REVIEW + AuditLog + SSE FLOW_UPDATED
    const r3 = await reportsService.submitPublicReport(
      flowRow.slug,
      { reason: 'Impersonation', details: 'Third distinct reporter confirms impersonation.' },
      '102.89.1.3',
    );

    expect(r3.flowFrozen).toBe(true);
    expect(r3.flowStatus).toBe(FlowStatus.UNDER_REVIEW);
    expect(flowRow.status).toBe(FlowStatus.UNDER_REVIEW);
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].action).toBe('FLOW_AUTO_FROZEN_REPORTS');
    expect(emitSpy).toHaveBeenCalledTimes(1);
  });

  it('handles 50 concurrent duplicate webhooks with EXACTLY ONE LedgerEntry & Flow credit', async () => {
    const SECRET = 'sk_test_phase7_load_secret';
    process.env.KORA_SECRET_KEY = SECRET;
    delete process.env.KORA_WEBHOOK_SECRET;

    const flowState = {
      id: 'flow-load-1',
      slug: 'load-test-flow',
      title: 'Load Test Pool',
      currency: 'NGN',
      status: FlowStatus.ACTIVE,
      feePayer: FeePayer.CONTRIBUTOR,
      raisedKobo: 0n,
      cashRecordedKobo: 0n,
      releasedKobo: 0n,
      settledAvailableKobo: 0n,
      firstPaymentAt: null as Date | null,
    };

    const contributionState = {
      id: 'contrib-load-1',
      flowId: 'flow-load-1',
      flowMemberId: null as string | null,
      reference: 'RF-LOAD50-001',
      receiptCode: 'RVR-LOAD50',
      currency: 'NGN',
      paymentCurrency: 'NGN',
      fxRateApplied: null as string | null,
      amountPaidSourceMinor: null as bigint | null,
      amountKobo: 500_000n,
      feeKobo: 15_000n,
      netKobo: 500_000n,
      source: ContributionSource.KORA,
      status: ContributionStatus.INITIATED as ContributionStatus,
      settlementStatus: SettlementStatus.PENDING_SETTLEMENT,
      paymentChannel: null as string | null,
      identityMode: IdentityMode.PUBLIC_NAME,
      amountHidden: false,
      displayName: 'Load Test Contributor',
      contributorEmail: 'load@riveflow.live',
      message: null as string | null,
      koraReference: null as string | null,
      amountMismatchFlag: false,
      paidAt: null as Date | null,
    };

    const ledgerEntries: Array<{ id: string; type: LedgerEntryType; kind: LedgerEntryKind; amountKobo: bigint }> =
      [];
    const webhookEvents = new Map<string, { id: string; eventId: string }>();
    let txChain: Promise<unknown> = Promise.resolve();

    const makeTx = () => ({
      $queryRaw: vi.fn(async () => [{ id: 'locked' }]),
      flow: {
        findUniqueOrThrow: vi.fn(async () => ({ ...flowState })),
        update: vi.fn(async ({ data }: { data: Partial<typeof flowState> }) => {
          Object.assign(flowState, data);
          return { ...flowState };
        }),
      },
      contribution: {
        findFirst: vi.fn(async () => ({ ...contributionState })),
        update: vi.fn(async ({ data }: { data: Partial<typeof contributionState> }) => {
          Object.assign(contributionState, data);
          return { ...contributionState };
        }),
        updateMany: vi.fn(
          async ({
            where,
            data,
          }: {
            where: { id: string; status?: { not?: ContributionStatus } };
            data: Partial<typeof contributionState>;
          }) => {
            if (
              where.id === contributionState.id &&
              (!where.status?.not || contributionState.status !== where.status.not)
            ) {
              Object.assign(contributionState, data);
              return { count: 1 };
            }
            return { count: 0 };
          },
        ),
      },
      ledgerEntry: {
        create: vi.fn(
          async ({
            data,
          }: {
            data: { type: LedgerEntryType; kind: LedgerEntryKind; amountKobo: bigint };
          }) => {
            const row = { id: `le-${ledgerEntries.length + 1}`, ...data };
            ledgerEntries.push(row);
            return row;
          },
        ),
      },
      webhookEvent: {
        create: vi.fn(async ({ data }: { data: { eventId: string } }) => {
          if (webhookEvents.has(data.eventId)) {
            throw new Prisma.PrismaClientKnownRequestError('Unique constraint', {
              code: 'P2002',
              clientVersion: '6.19.3',
            });
          }
          const rec = { id: `we-${webhookEvents.size + 1}`, eventId: data.eventId };
          webhookEvents.set(data.eventId, rec);
          return rec;
        }),
      },
      auditLog: {
        create: vi.fn(async () => ({ id: 'al-1' })),
      },
    });

    const prisma = {
      webhookEvent: {
        findUnique: vi.fn(
          async ({ where }: { where: { eventId: string } }) =>
            webhookEvents.get(where.eventId) ?? null,
        ),
      },
      $transaction: vi.fn(<T>(fn: (tx: ReturnType<typeof makeTx>) => Promise<T>) => {
        const next = txChain.then(async () => fn(makeTx()));
        txChain = next.catch(() => undefined);
        return next;
      }),
    } as unknown as PrismaService;

    const logger = new StructuredLoggerService();
    const payments = new PaymentsService(logger);
    vi.spyOn(payments, 'verifyCharge').mockResolvedValue({
      reference: 'KPY-LOAD-50',
      status: 'success',
      currency: 'NGN',
      amountMinor: 500_000n,
      amountPaidMinor: 500_000n,
      amountAcceptedMinor: 500_000n,
      feeMinor: 15_000n,
      settlementAmountMinor: null,
      settlementCurrency: null,
      paymentMethod: 'bank_transfer',
      paymentEvent: null,
      raw: {},
    });

    const webhooks = new WebhooksService(
      payments,
      new LedgerService(prisma, new EventBusService(), logger),
      { enqueueContributionReceipt: vi.fn(async () => undefined) } as unknown as NotificationsService,
      prisma,
      { getClient: vi.fn(() => null) } as unknown as RedisService,
      logger,
    );

    const data = {
      reference: 'KPY-LOAD-50',
      payment_reference: 'RF-LOAD50-001',
      amount: 5000,
      currency: 'NGN',
      status: 'success',
      payment_method: 'bank_transfer',
    };
    const sig = signKoraData(data, SECRET);

    const t0 = performance.now();
    const acks = await Promise.all(
      Array.from({ length: 50 }, () =>
        webhooks.handleKoraWebhook(sig, { event: 'charge.success', data }),
      ),
    );
    const elapsedMs = performance.now() - t0;

    expect(acks).toHaveLength(50);
    expect(acks.every((a) => a.received === true)).toBe(true);
    expect(ledgerEntries).toHaveLength(1);
    expect(flowState.raisedKobo).toBe(500_000n);
    expect(contributionState.status).toBe(ContributionStatus.SUCCESS);
    expect(webhookEvents.size).toBe(1);
    console.info(`[LOAD_BENCH] 50 concurrent duplicate webhooks processed in ${elapsedMs.toFixed(2)}ms`);
  });

  it('serves 100 concurrent public Flow reads with identical ETags and zero PII exposure', async () => {
    const mockFlow = {
      id: 'flow-read-100',
      ownerId: 'owner-1',
      slug: 'medical-care-demo',
      type: FlowType.POOL,
      category: FlowCategory.MEDICAL,
      title: 'Tunde Medical Surgery Support',
      story: 'Hospital bill support',
      coverImageUrl: null,
      galleryUrls: [],
      currency: 'NGN',
      acceptedPaymentCurrencies: ['NGN', 'USD', 'GHS'],
      targetKobo: 10_000_000n,
      deadlineAt: null,
      deadlinePolicy: DeadlinePolicy.NONE,
      status: FlowStatus.ACTIVE,
      overTargetPolicy: OverTargetPolicy.KEEP_OPEN,
      minContributionKobo: 50_000n,
      suggestedAmounts: [200_000, 500_000, 1_000_000],
      feePayer: FeePayer.CONTRIBUTOR,
      ledgerVisibility: LedgerVisibility.FULL,
      showRoster: false,
      showMessages: true,
      payeeKind: PayeeKind.INSTITUTION,
      passcodeHash: null,
      raisedKobo: 4_500_000n,
      cashRecordedKobo: 250_000n,
      releasedKobo: 0n,
      settledAvailableKobo: 4_250_000n,
      createdAt: new Date('2026-12-06T09:00:00.000Z'),
      owner: { displayName: 'Rasheed Y.', kycTier: KycTier.TIER_2, email: 'rasheed@riveflow.live' },
      payee: {
        rail: PayeeRail.BANK_ACCOUNT,
        currency: 'NGN',
        bankName: 'GTBank',
        accountMasked: '••••1234',
        resolvedName: 'LUTH FINANCE DEPT',
        nameMatchStatus: 'THIRD_PARTY',
        verifiedAt: new Date('2026-12-06T08:00:00.000Z'),
      },
      contributions: Array.from({ length: 20 }, (_, i) => ({
        id: `c-${i}`,
        receiptCode: `RVR-READ${i}`,
        displayName: `Donor ${i}`,
        contributorEmail: `secret${i}@example.com`,
        identityMode: i % 3 === 0 ? IdentityMode.ANON_TO_PUBLIC : IdentityMode.FIRST_NAME,
        amountHidden: i % 5 === 0,
        amountKobo: 200_000n,
        message: 'Blessings!',
        source: ContributionSource.KORA,
        paidAt: new Date('2026-12-06T10:00:00.000Z'),
        createdAt: new Date('2026-12-06T10:00:00.000Z'),
      })),
      updates: [],
      payoutRequests: [],
      members: [],
      _count: { contributions: 20 },
    };

    const prisma = {
      flow: {
        findUnique: vi.fn(async () => mockFlow),
      },
    } as unknown as PrismaService;

    const service = new ContributionsService(
      prisma,
      new PaymentsService(new StructuredLoggerService()),
    );

    const t0 = performance.now();
    const results = await Promise.all(
      Array.from({ length: 100 }, () => service.getPublicFlow('medical-care-demo')),
    );
    const elapsedMs = performance.now() - t0;

    expect(results).toHaveLength(100);
    const firstEtag = results[0].etag;
    expect(firstEtag).toBeTruthy();
    for (const res of results) {
      expect(res.etag).toBe(firstEtag);
      expect(JSON.stringify(res.dto)).not.toContain('@example.com');
      expect(JSON.stringify(res.dto)).not.toContain('rasheed@riveflow.live');
    }
    console.info(`[LOAD_BENCH] 100 concurrent public Flow reads served in ${elapsedMs.toFixed(2)}ms`);
  });
});
