import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  ContributionSource,
  FlowCategory,
  FlowStatus,
  FlowType,
  IdentityMode,
  LedgerEntryKind,
  MemberStatus,
} from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { hashMemberToken } from '../src/common/crypto/account-cipher';
import { StructuredLoggerService } from '../src/common/logger/structured-logger.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RedisService } from '../src/common/redis/redis.service';
import { MembersService } from '../src/modules/members/members.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { SharesService } from '../src/modules/shares/shares.service';
import { MeService } from '../src/modules/users/me.service';

describe('Phase 5 Share Kit, Member Token Portal, Clearance & /me Erasure', () => {
  it('generates ShareKit with ?s= channel URLs and 3 WhatsApp tones WITHOUT contributor PII', async () => {
    const prisma = {
      flow: {
        findUnique: vi.fn(async () => ({
          id: 'flow-5',
          slug: 'ss3-grad-2026',
          title: 'SS3 Graduation Dinner',
          type: FlowType.SPLIT,
          category: FlowCategory.SCHOOL,
          status: FlowStatus.ACTIVE,
          currency: 'NGN',
          acceptedPaymentCurrencies: ['NGN', 'USD'],
          targetKobo: 5_000_000n,
          raisedKobo: 2_500_000n,
          payee: {
            resolvedName: 'PTA TREASURY',
            accountMasked: '••••1234',
          },
          members: [
            { name: 'Ade', shareKobo: 500_000n, paidKobo: 500_000n, status: MemberStatus.CLEARED },
          ],
        })),
      },
    } as unknown as PrismaService;

    const kit = await new SharesService(prisma).getShareKit('flow-5');
    expect(kit.whatsappLink).toContain('?s=wa');
    expect(kit.qrLink).toContain('?s=qr');
    expect(kit.flyerLink).toContain('?s=flyer');
    expect(kit.captions.map((c) => c.tone)).toEqual(['warm', 'direct', 'formal']);
    expect(kit.memberCards).toHaveLength(1);
    expect(JSON.stringify(kit)).not.toContain('accessToken');
  });

  it('verifies Split member SHA-256 token, returns 50k->20k->30k timeline & signed Clearance code, and rejects rotated tokens', async () => {
    const rawToken = 'valid_member_token_xyz';
    const validHash = hashMemberToken(rawToken);
    const memberId = '11111111-1111-4111-8111-111111111111';

    const prisma = {
      flowMember: {
        findUnique: vi.fn(async ({ where }: { where: { accessTokenHash?: string; id?: string } }) => {
          if (where.accessTokenHash === validHash || where.id === memberId) {
            return {
              id: memberId,
              flowId: 'flow-split',
              name: 'Chinedu Okafor',
              shareKobo: 10_000_000n, // ₦100,000
              paidKobo: 10_000_000n, // 50k + 20k + 30k = 100k CLEARED
              status: MemberStatus.CLEARED,
              updatedAt: new Date('2026-12-06T12:00:00.000Z'),
              flow: {
                id: 'flow-split',
                slug: 'estate-levy-2026',
                title: 'Estate Security Levy',
                type: FlowType.SPLIT,
                status: FlowStatus.ACTIVE,
                currency: 'NGN',
                acceptedPaymentCurrencies: ['NGN'],
                deadlineAt: null,
                owner: { displayName: 'Rasheed Y.' },
                payee: { resolvedName: 'ESTATE ASSOC', accountMasked: '••••9012' },
              },
              contributions: [
                {
                  id: 'c1',
                  reference: 'RF-1',
                  receiptCode: 'RVR-1',
                  amountKobo: 5_000_000n,
                  paidAt: new Date('2026-12-01T10:00:00.000Z'),
                  createdAt: new Date('2026-12-01T10:00:00.000Z'),
                  ledgerEntries: [{ kind: LedgerEntryKind.CONTRIBUTION }],
                },
                {
                  id: 'c2',
                  reference: 'RF-2',
                  receiptCode: 'RVR-2',
                  amountKobo: 2_000_000n,
                  paidAt: new Date('2026-12-03T10:00:00.000Z'),
                  createdAt: new Date('2026-12-03T10:00:00.000Z'),
                  ledgerEntries: [{ kind: LedgerEntryKind.CONTRIBUTION }],
                },
                {
                  id: 'c3',
                  reference: 'RF-3',
                  receiptCode: 'RVR-3',
                  amountKobo: 3_000_000n,
                  paidAt: new Date('2026-12-06T10:00:00.000Z'),
                  createdAt: new Date('2026-12-06T10:00:00.000Z'),
                  ledgerEntries: [{ kind: LedgerEntryKind.CONTRIBUTION }],
                },
              ],
            };
          }
          return null;
        }),
      },
    } as unknown as PrismaService;

    const service = new MembersService(
      prisma,
      { getClient: () => null } as unknown as RedisService,
      {} as NotificationsService,
    );

    const portal = await service.getPublicMemberPortal('estate-levy-2026', rawToken);
    expect(portal.status).toBe(MemberStatus.CLEARED);
    expect(portal.remainingKobo).toBe('0');
    expect(portal.timeline.map((t) => t.amountKobo)).toEqual([
      '5000000',
      '2000000',
      '3000000',
    ]);
    expect(portal.clearanceCode).toMatch(/^RVC-[A-F0-9]{10}-/);

    const cert = await service.getPublicClearanceCertificate(portal.clearanceCode!);
    expect(cert.memberName).toBe('Chinedu Okafor');
    expect(cert.paidKobo).toBe('10000000');

    await expect(
      service.getPublicMemberPortal('estate-levy-2026', 'rotated_bad_token'),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.getPublicClearanceCertificate(`${portal.clearanceCode!.slice(0, -1)}x`),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('handles /me magic link & PII anonymization while preserving immutable ledger numbers', async () => {
    const contributions = [
      {
        id: 'c-me-1',
        reference: 'RF-ME1',
        receiptCode: 'RVR-ME1',
        currency: 'NGN',
        paymentCurrency: 'NGN',
        amountKobo: 1_000_000n,
        source: ContributionSource.KORA,
        status: 'SUCCESS',
        identityMode: IdentityMode.PUBLIC_NAME as IdentityMode,
        amountHidden: false,
        displayName: 'Tunde Adeyemi',
        contributorEmail: 'tunde@example.com' as string | null,
        message: 'Blessings!' as string | null,
        paidAt: new Date('2026-12-06T09:00:00.000Z'),
        createdAt: new Date('2026-12-06T09:00:00.000Z'),
        flow: { title: 'Reunion', slug: 'reunion-1' },
      },
    ];

    const tx = {
      contribution: {
        updateMany: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          for (const row of contributions) {
            row.contributorEmail = data.contributorEmail as string;
            row.displayName = data.displayName as string;
            row.message = data.message as string;
            row.identityMode = data.identityMode as IdentityMode;
            row.amountHidden = data.amountHidden as boolean;
          }
          return { count: contributions.length };
        }),
      },
      auditLog: { create: vi.fn(async () => ({})) },
    };

    const prisma = {
      contribution: {
        findMany: vi.fn(async ({ where }: { where: { contributorEmail: string } }) =>
          contributions.filter((c) => c.contributorEmail === where.contributorEmail),
        ),
      },
      $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    let capturedMagicUrl = '';
    const notifications = {
      enqueueTemplateEmail: vi.fn(async (p: { html: string }) => {
        const match = /token=([^"&]+)/.exec(p.html);
        if (match) capturedMagicUrl = decodeURIComponent(match[1]);
      }),
    } as unknown as NotificationsService;

    const me = new MeService(
      prisma,
      { getClient: () => null } as unknown as RedisService,
      notifications,
      new StructuredLoggerService(),
    );

    await me.requestMagicLink('tunde@example.com');
    expect(capturedMagicUrl.length).toBeGreaterThan(10);

    const history = await me.getHistory(capturedMagicUrl);
    expect(history.count).toBe(1);
    expect(history.items[0].amountKobo).toBe('1000000');

    const anon = await me.anonymizeMyData(capturedMagicUrl);
    expect(anon).toEqual({ anonymized: true, recordsUpdated: 1 });
    // PII erased, ledger amount preserved intact!
    expect(contributions[0].contributorEmail).toBeNull();
    expect(contributions[0].message).toBeNull();
    expect(contributions[0].amountKobo).toBe(1_000_000n);
    // Token consumed — second attempt throws 401
    await expect(me.getHistory(capturedMagicUrl)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
