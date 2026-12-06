import { HttpException, HttpStatus } from '@nestjs/common';
import {
  ContributionSource,
  ContributionStatus,
  DeadlinePolicy,
  FeePayer,
  FlowCategory,
  FlowStatus,
  FlowType,
  IdentityMode,
  LedgerVisibility,
  MemberStatus,
  OverTargetPolicy,
  PayeeKind,
  SettlementStatus,
} from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { EventBusService } from '../src/common/events/event-bus.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RedisService } from '../src/common/redis/redis.service';
import { FlowsService } from '../src/modules/flows/flows.service';
import { MembersService } from '../src/modules/members/members.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { UpdatesService } from '../src/modules/updates/updates.service';

describe('Phase 4 Organiser Overview, Privacy CSV, 24h Nudge & Update Tombstones', () => {
  const baseFlow = {
    id: 'flow-org-1',
    ownerId: 'user-1',
    slug: 'reunion-2026-abcd1234',
    type: FlowType.SPLIT,
    category: FlowCategory.FAMILY,
    title: 'Reunion 2026',
    story: 'Year end gathering',
    coverImageUrl: null,
    galleryUrls: [],
    currency: 'NGN',
    acceptedPaymentCurrencies: ['NGN', 'USD'],
    targetKobo: 10_000_000n,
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
    payeeKind: PayeeKind.INDIVIDUAL,
    passcodeHash: null,
    raisedKobo: 4_500_000n,
    cashRecordedKobo: 500_000n,
    releasedKobo: 1_000_000n,
    settledAvailableKobo: 3_500_000n,
    firstPaymentAt: new Date('2026-12-06T08:00:00.000Z'),
    createdAt: new Date('2026-12-06T07:00:00.000Z'),
    updatedAt: new Date('2026-12-06T09:00:00.000Z'),
    payee: null,
  };

  it('computes single-query Overview aggregates & ?s= attribution cleanly', async () => {
    const prisma = {
      flow: { findUnique: vi.fn(async () => baseFlow) },
      contribution: {
        groupBy: vi.fn(async () => [
          { attributionSource: 'wa', _count: { _all: 5 }, _sum: { amountKobo: 2_500_000n } },
          { attributionSource: 'qr', _count: { _all: 2 }, _sum: { amountKobo: 2_000_000n } },
        ]),
        count: vi.fn(async ({ where }: { where: { source?: ContributionSource } }) =>
          where.source === ContributionSource.CASH_RECORDED ? 1 : 8,
        ),
      },
      pledge: {
        aggregate: vi.fn(async () => ({
          _count: { _all: 3 },
          _sum: { amountKobo: 1_500_000n },
        })),
      },
      flowCollaborator: {
        findMany: vi.fn(async () => []),
      },
    } as unknown as PrismaService;

    const service = new FlowsService(prisma);
    const overview = await service.getOverview(baseFlow.id);

    expect(overview.confirmedCount).toBe(8);
    expect(overview.cashCount).toBe(1);
    expect(overview.pledgedCount).toBe(3);
    expect(overview.pledgedTotalKobo).toBe('1500000');
    expect(overview.pendingSettlementKobo).toBe('1000000'); // 4.5M raised - 3.5M settled
    expect(overview.availableToDisburseKobo).toBe('2500000'); // 3.5M settled - 1M released
    expect(overview.attribution).toEqual([
      { source: 'wa', count: 5, totalKobo: '2500000' },
      { source: 'qr', count: 2, totalKobo: '2000000' },
      { source: 'flyer', count: 0, totalKobo: '0' },
      { source: 'link', count: 0, totalKobo: '0' },
    ]);
  });

  it('redacts ANON_TO_ALL identity/email in organiser list & CSV export and sanitizes CSV formulas', async () => {
    const contribRows = [
      {
        id: 'c1',
        reference: 'RF-ANON-1',
        receiptCode: 'RVR-A1',
        displayName: 'Top Secret Donor',
        contributorEmail: 'secret@example.com',
        amountKobo: 1_000_000n,
        feeKobo: 30_000n,
        netKobo: 1_000_000n,
        paymentCurrency: 'NGN',
        source: ContributionSource.KORA,
        status: ContributionStatus.SUCCESS,
        settlementStatus: SettlementStatus.SETTLED,
        paymentChannel: 'bank_transfer',
        identityMode: IdentityMode.ANON_TO_ALL,
        amountHidden: true,
        message: 'Blessings',
        attributionSource: 'wa',
        amountMismatchFlag: false,
        paidAt: new Date('2026-12-06T10:00:00.000Z'),
        createdAt: new Date('2026-12-06T10:00:00.000Z'),
      },
      {
        id: 'c2',
        reference: 'RF-FORMULA-2',
        receiptCode: 'RVR-B2',
        displayName: '=CMD()',
        contributorEmail: 'public@example.com',
        amountKobo: 500_000n,
        feeKobo: 15_000n,
        netKobo: 500_000n,
        paymentCurrency: 'NGN',
        source: ContributionSource.KORA,
        status: ContributionStatus.SUCCESS,
        settlementStatus: SettlementStatus.SETTLED,
        paymentChannel: 'card',
        identityMode: IdentityMode.ANON_TO_PUBLIC,
        amountHidden: false,
        message: null,
        attributionSource: 'qr',
        amountMismatchFlag: false,
        paidAt: new Date('2026-12-06T09:00:00.000Z'),
        createdAt: new Date('2026-12-06T09:00:00.000Z'),
      },
    ];

    const prisma = {
      flow: { findUnique: vi.fn(async () => baseFlow) },
      contribution: {
        findMany: vi.fn(async () => contribRows),
      },
    } as unknown as PrismaService;

    const service = new FlowsService(prisma);
    const page = await service.listOrganiserContributions(baseFlow.id, {});

    expect(page.items[0].displayName).toBe('Anonymous');
    expect(page.items[0].email).toBeNull();
    expect(page.items[1].displayName).toBe('=CMD()');
    expect(page.items[1].email).toBe('public@example.com');

    const csv = await service.exportContributionsCsv(baseFlow.id);
    expect(csv).not.toContain('Top Secret Donor');
    expect(csv).not.toContain('secret@example.com');
    expect(csv).toContain("'=CMD()"); // formula-injection neutralized!
  });

  it('enforces 24h nudge throttling per member and builds normalized Nigeria wa.me links', async () => {
    let storedLastNudgedAt: Date | null = null;
    const prisma = {
      flow: { findUnique: vi.fn(async () => baseFlow) },
      flowMember: {
        findFirst: vi.fn(async () => ({
          id: 'mem-1',
          flowId: baseFlow.id,
          name: 'Ade',
          contact: '08012345678',
          shareKobo: 500_000n,
          paidKobo: 0n,
          status: MemberStatus.OWING,
          lastNudgedAt: storedLastNudgedAt,
        })),
        update: vi.fn(async ({ data }: { data: { lastNudgedAt: Date } }) => {
          storedLastNudgedAt = data.lastNudgedAt;
          return {
            id: 'mem-1',
            lastNudgedAt: storedLastNudgedAt,
          };
        }),
      },
    } as unknown as PrismaService;

    const notifications = {
      logWhatsAppNotification: vi.fn(async () => undefined),
      enqueueTemplateEmail: vi.fn(async () => undefined),
    } as unknown as NotificationsService;

    const redis = { getClient: () => null } as unknown as RedisService;
    const members = new MembersService(prisma, redis, notifications);

    const first = await members.nudgeMember(baseFlow.id, 'mem-1');
    expect(first.nudged).toBe(true);
    expect(first.waMeUrl).toContain('https://wa.me/2348012345678?text=');

    try {
      await members.nudgeMember(baseFlow.id, 'mem-1');
      expect.unreachable('Expected 429 cooldown error');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it('creates an immutable tombstone when an update is deleted', async () => {
    let deletedAtValue: Date | null = null;
    const tx = {
      flowUpdate: {
        update: vi.fn(async ({ data }: { data: { deletedAt: Date } }) => {
          deletedAtValue = data.deletedAt;
          return {
            id: 'upd-1',
            flowId: baseFlow.id,
            body: 'Original body',
            imageUrls: ['https://cdn/pic.webp'],
            isSystem: false,
            deletedAt: deletedAtValue,
            createdAt: new Date('2026-12-06T08:00:00.000Z'),
          };
        }),
      },
      auditLog: { create: vi.fn(async () => ({})) },
    };

    const prisma = {
      flow: { findUnique: vi.fn(async () => baseFlow) },
      flowUpdate: {
        findFirst: vi.fn(async () => ({
          id: 'upd-1',
          flowId: baseFlow.id,
          body: 'Original body',
          imageUrls: ['https://cdn/pic.webp'],
          isSystem: false,
          deletedAt: null,
          createdAt: new Date('2026-12-06T08:00:00.000Z'),
        })),
      },
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const eventBus = new EventBusService();
    const emitSpy = vi.spyOn(eventBus, 'emitFlowEvent');
    const updates = new UpdatesService(
      prisma,
      eventBus,
      {} as NotificationsService,
    );

    const tomb = await updates.removeWithTombstone(baseFlow.id, 'upd-1', 'user-1');
    expect(tomb.isDeleted).toBe(true);
    expect(tomb.body).toBe('[Update removed by organiser]');
    expect(tomb.imageUrls).toEqual([]);
    expect(emitSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'FLOW_UPDATED', slug: baseFlow.slug }),
    );
  });
});
