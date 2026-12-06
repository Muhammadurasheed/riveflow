import { NotFoundException } from '@nestjs/common';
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
  LedgerVisibility,
  MemberStatus,
  OverTargetPolicy,
  PayeeKind,
  PayeeRail,
  SettlementStatus,
} from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { EventBusService } from '../src/common/events/event-bus.service';
import { StructuredLoggerService } from '../src/common/logger/structured-logger.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { QueueService } from '../src/common/queue/queue.service';
import { ContributionsReconcilerService } from '../src/modules/contributions/contributions.reconciler';
import { ContributionsService } from '../src/modules/contributions/contributions.service';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { PaymentsService } from '../src/modules/payments/payments.service';

describe('Public Read Privacy, Status Polling & Kora Checkout/Reconciler Contracts', () => {
  const sampleFlow = {
    id: 'flow-privacy-1',
    ownerId: 'owner-1',
    slug: 'medical-bill-88881111',
    type: FlowType.POOL,
    category: FlowCategory.MEDICAL,
    title: 'Mama Surgery Fund',
    story: 'Urgent medical support',
    coverImageUrl: null,
    galleryUrls: [],
    currency: 'NGN',
    acceptedPaymentCurrencies: ['NGN', 'USD'],
    targetKobo: 5_000_000n,
    deadlineAt: null,
    deadlinePolicy: DeadlinePolicy.NONE,
    status: FlowStatus.ACTIVE,
    overTargetPolicy: OverTargetPolicy.KEEP_OPEN,
    minContributionKobo: 50_000n,
    suggestedAmounts: [200_000, 500_000],
    feePayer: FeePayer.CONTRIBUTOR,
    ledgerVisibility: LedgerVisibility.FULL,
    showRoster: true,
    showMessages: true,
    payeeKind: PayeeKind.INSTITUTION,
    passcodeHash: null,
    raisedKobo: 3_000_000n,
    cashRecordedKobo: 0n,
    releasedKobo: 0n,
    settledAvailableKobo: 3_000_000n,
    createdAt: new Date('2026-12-06T10:00:00.000Z'),
    owner: { displayName: 'Rasheed Y.', kycTier: KycTier.TIER_1, email: 'secret-owner@example.com' },
    payee: {
      rail: PayeeRail.BANK_ACCOUNT,
      currency: 'NGN',
      bankName: 'GTBank',
      accountMasked: '••••6789',
      accountNumberEnc: 'SHOULD_NEVER_LEAK',
      resolvedName: 'LUTH FINANCE OFFICE',
      nameMatchStatus: 'THIRD_PARTY',
      verifiedAt: new Date('2026-12-06T09:00:00.000Z'),
    },
    contributions: [
      {
        id: 'c1',
        receiptCode: 'RVR-ANONALL',
        displayName: 'Secret VIP Donor',
        contributorEmail: 'vip@secret.org',
        identityMode: IdentityMode.ANON_TO_ALL,
        amountHidden: true,
        amountKobo: 2_000_000n,
        message: 'Get well soon',
        source: ContributionSource.KORA,
        paidAt: new Date('2026-12-06T10:05:00.000Z'),
        createdAt: new Date('2026-12-06T10:05:00.000Z'),
      },
      {
        id: 'c2',
        receiptCode: 'RVR-FIRSTN',
        displayName: 'Amina Omodara',
        contributorEmail: 'amina@example.com',
        identityMode: IdentityMode.FIRST_NAME,
        amountHidden: false,
        amountKobo: 1_000_000n,
        message: 'Praying for speedy recovery',
        source: ContributionSource.KORA,
        paidAt: new Date('2026-12-06T10:04:00.000Z'),
        createdAt: new Date('2026-12-06T10:04:00.000Z'),
      },
    ],
    updates: [],
    payoutRequests: [],
    members: [
      {
        name: 'Uncle Musa',
        contact: '+2348099988877',
        accessTokenHash: 'hash_never_leak',
        status: MemberStatus.PARTIAL,
        shareKobo: 1_000_000n,
        paidKobo: 500_000n,
      },
    ],
    _count: { contributions: 2 },
  };

  it('returns identical 404 NotFoundException for non-existent slugs and DRAFT slugs', async () => {
    const prisma = {
      flow: {
        findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => {
          if (where.slug === 'draft-slug') {
            return { ...sampleFlow, slug: 'draft-slug', status: FlowStatus.DRAFT };
          }
          return null;
        }),
      },
    } as unknown as PrismaService;

    const service = new ContributionsService(
      prisma,
      new PaymentsService(new StructuredLoggerService()),
    );

    let errMissing: NotFoundException | null = null;
    let errDraft: NotFoundException | null = null;
    try {
      await service.getPublicFlow('no-such-flow');
    } catch (e) {
      errMissing = e as NotFoundException;
    }
    try {
      await service.getPublicFlow('draft-slug');
    } catch (e) {
      errDraft = e as NotFoundException;
    }

    expect(errMissing).toBeInstanceOf(NotFoundException);
    expect(errDraft).toBeInstanceOf(NotFoundException);
    expect(errMissing?.getResponse()).toEqual(errDraft?.getResponse());
  });

  it('strips all contributor emails, hidden names/amounts, member contacts/tokens, and encrypted payee accounts from public responses', async () => {
    const prisma = {
      flow: {
        findUnique: vi.fn(async () => sampleFlow),
      },
      contribution: {
        findUnique: vi.fn(
          async ({ where }: { where: { reference?: string; receiptCode?: string } }) => {
            if (where.reference === 'RF-STATUS-1') {
              return {
                reference: 'RF-STATUS-1',
                status: ContributionStatus.SUCCESS,
                settlementStatus: SettlementStatus.SETTLED,
                amountKobo: 2_000_000n,
                currency: 'NGN',
                paymentCurrency: 'NGN',
                receiptCode: 'RVR-ANONALL',
                paidAt: new Date('2026-12-06T10:05:00.000Z'),
                flow: { slug: sampleFlow.slug },
                contributorEmail: 'vip@secret.org',
                displayName: 'Secret VIP Donor',
              };
            }
            if (where.receiptCode === 'RVR-ANONALL') {
              return {
                ...sampleFlow.contributions[0],
                reference: 'RF-STATUS-1',
                status: ContributionStatus.SUCCESS,
                paymentCurrency: 'NGN',
                currency: 'NGN',
                paymentChannel: 'bank_transfer',
                flow: sampleFlow,
              };
            }
            return null;
          },
        ),
      },
    } as unknown as PrismaService;

    const service = new ContributionsService(
      prisma,
      new PaymentsService(new StructuredLoggerService()),
    );
    const { dto, etag } = await service.getPublicFlow(sampleFlow.slug);

    const serialized = JSON.stringify(dto);
    expect(etag).toMatch(/^"[a-f0-9]+"$/);
    expect(serialized).not.toContain('vip@secret.org');
    expect(serialized).not.toContain('amina@example.com');
    expect(serialized).not.toContain('Secret VIP Donor');
    expect(serialized).not.toContain('SHOULD_NEVER_LEAK');
    expect(serialized).not.toContain('hash_never_leak');
    expect(serialized).not.toContain('+2348099988877');

    expect(dto.contributions[0]).toMatchObject({
      displayName: 'Anonymous',
      amountKobo: null,
      isAnonymous: true,
      amountHidden: true,
    });
    expect(dto.contributions[1]).toMatchObject({
      displayName: 'Amina O.',
      amountKobo: '1000000',
      isAnonymous: false,
      amountHidden: false,
    });

    const pollingStatus = await service.getPublicContributionStatus('RF-STATUS-1');
    expect(JSON.stringify(pollingStatus)).not.toContain('vip@secret.org');
    expect(JSON.stringify(pollingStatus)).not.toContain('Secret VIP Donor');

    const receiptVerify = await service.verifyPublicReceipt('RVR-ANONALL');
    expect(receiptVerify.displayName).toBe('Anonymous');
    expect(receiptVerify.amountKobo).toBeNull();
    expect(JSON.stringify(receiptVerify)).not.toContain('vip@secret.org');
  });

  it('initializes Kora Checkout with major-unit amount, explicit merchant_bears_cost, DCC params, and <=5 metadata keys', async () => {
    process.env.KORA_SECRET_KEY = 'sk_test_live_contract_check';
    process.env.KORA_PUBLIC_KEY = 'pk_test_live_contract_check';

    let capturedBody: Record<string, unknown> = {};
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (_url, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            status: true,
            message: 'Charge created successfully',
            data: {
              reference: capturedBody.reference,
              checkout_url: 'https://checkout.korapay.com/pay/test-123',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

    const payments = new PaymentsService(new StructuredLoggerService());
    const init = await payments.initializeCharge({
      reference: 'RF-DCC-001',
      amountMinor: 1_500_050n,
      currency: 'NGN',
      paymentCurrency: 'USD',
      settlementCurrency: 'NGN',
      merchantBearsCost: false,
      customerEmail: 'diaspora@example.com',
      customerName: 'Brother in NY',
      narration: 'Family reunion contribution',
      redirectUrl: 'https://riveflow.live/f/demo?ref=RF-DCC-001',
      notificationUrl: 'https://api.riveflow.live/webhooks/kora',
      metadata: {
        flowId: 'f1',
        flowSlug: 'demo',
        extra_invalid_key: 'dropped',
      },
    });

    fetchSpy.mockRestore();

    expect(init.checkoutUrl).toBe('https://checkout.korapay.com/pay/test-123');
    expect(capturedBody.amount).toBe(15000.5);
    expect(capturedBody.merchant_bears_cost).toBe(false);
    expect(capturedBody.payment_currency).toBe('USD');
    expect(capturedBody.settlement_currency).toBe('NGN');
    expect(Object.keys(capturedBody.metadata as Record<string, unknown>)).toEqual([
      'flowId',
      'flowSlug',
    ]);
  });

  it('runs 2-minute reconciler & 30-minute abandoned cleanup via the same ledger confirmation path', async () => {
    process.env.KORA_SECRET_KEY = 'sk_test_reconcile_key';
    const logger = new StructuredLoggerService();
    const payments = new PaymentsService(logger);
    const confirmMock = vi.fn(async () => ({
      credited: true,
      alreadyProcessed: false,
      contributionId: 'c-pending',
      flowId: 'flow-1',
      flowSlug: 'demo',
      receiptCode: 'RVR-REC1',
      creditedAmountKobo: 500_000n,
      currency: 'NGN',
      amountMismatchFlag: false,
      recipientEmail: 'payer@example.com',
      recipientName: 'Payer',
      flowTitle: 'Demo',
    }));

    const ledger = {
      confirmVerifiedKoraContribution: confirmMock,
      markKoraChargeFailed: vi.fn(),
    } as unknown as LedgerService;

    const notifications = {
      enqueueContributionReceipt: vi.fn(async () => undefined),
    } as unknown as NotificationsService;

    const prisma = {
      contribution: {
        findMany: vi.fn(async () => [
          { id: 'c-pending', reference: 'RF-PEND-1', koraReference: null },
        ]),
        updateMany: vi.fn(async () => ({ count: 3 })),
      },
    } as unknown as PrismaService;

    vi.spyOn(payments, 'verifyCharge').mockResolvedValue({
      reference: 'RF-PEND-1',
      status: 'success',
      currency: 'NGN',
      amountMinor: 500_000n,
      amountPaidMinor: 500_000n,
      amountAcceptedMinor: 500_000n,
      feeMinor: 7_500n,
      settlementAmountMinor: null,
      settlementCurrency: null,
      paymentMethod: 'bank_transfer',
      paymentEvent: null,
      raw: {},
    });

    const queue = { getClient: () => null } as unknown as QueueService;
    const reconciler = new ContributionsReconcilerService(
      prisma,
      queue,
      payments,
      ledger,
      notifications,
      logger,
    );

    const recStats = await reconciler.reconcilePendingOnce();
    expect(recStats).toEqual({ checked: 1, credited: 1, failed: 0 });
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(notifications.enqueueContributionReceipt).toHaveBeenCalledTimes(1);

    const abandonedStats = await reconciler.cleanupAbandonedOnce();
    expect(abandonedStats).toEqual({ abandoned: 3 });

    expect(EventBusService).toBeDefined();
  });
});
