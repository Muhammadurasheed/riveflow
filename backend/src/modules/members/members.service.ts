import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FlowMember, FlowStatus, FlowType, LedgerEntryKind, MemberStatus } from '@prisma/client';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { hashMemberToken } from '../../common/crypto/account-cipher';
import { minorToMajorString } from '../../common/money/money.math';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { escapeHtml, NotificationsService } from '../notifications/notifications.service';
import {
  PublicClearanceDto,
  PublicMemberPortalDto,
} from './members-portal.dto';
import {
  AddMemberDto,
  BulkNudgeItemDto,
  MemberResponseDto,
  NudgeMemberResponseDto,
  ParseMemberListDto,
  UpdateMemberDto,
} from './members.dto';
import { ParsedRosterRow, parseRosterLines, RosterParseResult } from './members.parser';

function serializeMember(m: FlowMember, rawToken?: string): MemberResponseDto {
  return {
    id: m.id,
    flowId: m.flowId,
    name: m.name,
    contact: m.contact,
    expectedCurrency: m.expectedCurrency,
    shareKobo: m.shareKobo !== null ? m.shareKobo.toString() : null,
    paidKobo: m.paidKobo.toString(),
    status: m.status,
    lastNudgedAt: m.lastNudgedAt ? m.lastNudgedAt.toISOString() : null,
    ...(rawToken ? { personalToken: rawToken } : {}),
  };
}

const NUDGE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class MembersService {
  private readonly fallbackImportCache = new Map<string, ParsedRosterRow[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(flowId: string): Promise<MemberResponseDto[]> {
    const members = await this.prisma.flowMember.findMany({
      where: { flowId },
      orderBy: { createdAt: 'asc' },
    });
    return members.map((m) => serializeMember(m));
  }

  async parseList(flowId: string, dto: ParseMemberListDto): Promise<RosterParseResult> {
    const flow = await this.prisma.flow.findUniqueOrThrow({ where: { id: flowId } });
    const existing = await this.prisma.flowMember.findMany({
      where: { flowId },
      select: { contact: true },
    });
    const existingContacts = new Set(
      existing.map((m) => m.contact?.toLowerCase()).filter((v): v is string => Boolean(v)),
    );
    return parseRosterLines(dto.text, {
      requireShare: dto.requireShare ?? flow.type === FlowType.SPLIT,
      existingContacts,
    });
  }

  async validateCsv(
    flowId: string,
    dto: ParseMemberListDto,
  ): Promise<RosterParseResult & { importToken: string }> {
    const result = await this.parseList(flowId, dto);
    const importToken = `imp_${randomBytes(16).toString('hex')}`;

    const client = this.redis.getClient();
    if (client) {
      await client.set(`rf:csv:${flowId}:${importToken}`, JSON.stringify(result.validRows), {
        ex: 900,
      });
    } else {
      this.fallbackImportCache.set(`${flowId}:${importToken}`, result.validRows);
    }

    return { ...result, importToken };
  }

  async commitCsv(
    flowId: string,
    importToken: string,
  ): Promise<{ inserted: number; members: MemberResponseDto[] }> {
    const cacheKey = `rf:csv:${flowId}:${importToken}`;
    const lockKey = `rf:csv-done:${flowId}:${importToken}`;
    const client = this.redis.getClient();

    let rows: ParsedRosterRow[] | null = null;

    if (client) {
      const alreadyDone = await client.get<string>(lockKey);
      if (alreadyDone) {
        return { inserted: 0, members: [] };
      }
      const raw = await client.get<string>(cacheKey);
      if (raw) {
        rows = typeof raw === 'string' ? (JSON.parse(raw) as ParsedRosterRow[]) : (raw as ParsedRosterRow[]);
      }
    } else {
      rows = this.fallbackImportCache.get(`${flowId}:${importToken}`) ?? null;
    }

    if (!rows) {
      throw new BadRequestException({
        code: 'IMPORT_TOKEN_EXPIRED',
        message: 'That import preview expired. Please re-validate your list.',
      });
    }

    const createdMembers = await this.prisma.$transaction(async (tx) => {
      const results: MemberResponseDto[] = [];
      for (const row of rows) {
        const rawToken = randomBytes(24).toString('base64url');
        const created = await tx.flowMember.create({
          data: {
            flowId,
            name: row.name,
            contact: row.contact,
            shareKobo: row.shareKobo ? BigInt(row.shareKobo) : null,
            accessTokenHash: hashMemberToken(rawToken),
          },
        });
        results.push(serializeMember(created, rawToken));
      }
      return results;
    });

    if (client) {
      await client.set(lockKey, '1', { ex: 3600 });
      await client.del(cacheKey);
    } else {
      this.fallbackImportCache.delete(`${flowId}:${importToken}`);
    }

    return { inserted: createdMembers.length, members: createdMembers };
  }

  async addOne(flowId: string, dto: AddMemberDto): Promise<MemberResponseDto> {
    const rawToken = randomBytes(24).toString('base64url');
    const created = await this.prisma.flowMember.create({
      data: {
        flowId,
        name: dto.name.trim(),
        contact: dto.contact?.trim() || null,
        expectedCurrency: dto.expectedCurrency?.trim().toUpperCase() || null,
        shareKobo: dto.shareKobo ? BigInt(dto.shareKobo) : null,
        accessTokenHash: hashMemberToken(rawToken),
      },
    });
    return serializeMember(created, rawToken);
  }

  async updateOne(flowId: string, memberId: string, dto: UpdateMemberDto): Promise<MemberResponseDto> {
    const existing = await this.prisma.flowMember.findFirst({
      where: { id: memberId, flowId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'MEMBER_NOT_FOUND', message: 'Member not found.' });
    }

    let nextStatus = existing.status;
    if (dto.excused === true) {
      nextStatus = MemberStatus.EXCUSED;
    } else if (dto.excused === false && existing.status === MemberStatus.EXCUSED) {
      const share = dto.shareKobo ? BigInt(dto.shareKobo) : existing.shareKobo;
      if (share && existing.paidKobo >= share) {
        nextStatus = existing.paidKobo > share ? MemberStatus.OVERPAID : MemberStatus.CLEARED;
      } else {
        nextStatus = existing.paidKobo > 0n ? MemberStatus.PARTIAL : MemberStatus.OWING;
      }
    }

    const updated = await this.prisma.flowMember.update({
      where: { id: memberId },
      data: {
        name: dto.name?.trim(),
        shareKobo:
          dto.shareKobo === undefined
            ? undefined
            : dto.shareKobo === null
              ? null
              : BigInt(dto.shareKobo),
        status: nextStatus,
      },
    });

    return serializeMember(updated);
  }

  async removeOne(flowId: string, memberId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.flowMember.findFirst({
      where: { id: memberId, flowId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'MEMBER_NOT_FOUND', message: 'Member not found.' });
    }
    if (existing.paidKobo > 0n) {
      throw new ConflictException({
        code: 'MEMBER_HAS_PAYMENTS',
        message: 'Members with recorded payments cannot be removed. Mark them as excused instead.',
      });
    }
    await this.prisma.flowMember.delete({ where: { id: memberId } });
    return { deleted: true };
  }

  async rotateToken(flowId: string, memberId: string): Promise<MemberResponseDto> {
    const existing = await this.prisma.flowMember.findFirst({
      where: { id: memberId, flowId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'MEMBER_NOT_FOUND', message: 'Member not found.' });
    }
    const rawToken = randomBytes(24).toString('base64url');
    const updated = await this.prisma.flowMember.update({
      where: { id: memberId },
      data: { accessTokenHash: hashMemberToken(rawToken) },
    });
    return serializeMember(updated, rawToken);
  }

  /**
   * Sends a polite payment nudge, strictly throttled to at most once every 24 hours per member.
   */
  async nudgeMember(flowId: string, memberId: string): Promise<NudgeMemberResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const member = await this.prisma.flowMember.findFirst({
      where: { id: memberId, flowId },
    });
    if (!member) {
      throw new NotFoundException({ code: 'MEMBER_NOT_FOUND', message: 'Member not found.' });
    }

    if (member.status === MemberStatus.CLEARED || member.status === MemberStatus.OVERPAID || member.status === MemberStatus.EXCUSED) {
      throw new ConflictException({
        code: 'MEMBER_NOT_OWING',
        message: 'This member has already settled or been excused.',
      });
    }

    const now = new Date();
    if (member.lastNudgedAt) {
      const elapsedMs = now.getTime() - member.lastNudgedAt.getTime();
      if (elapsedMs < NUDGE_COOLDOWN_MS) {
        const hoursLeft = Math.max(1, Math.ceil((NUDGE_COOLDOWN_MS - elapsedMs) / 3_600_000));
        throw new HttpException(
          {
            code: 'NUDGE_COOLDOWN_24H',
            message: `Already nudged recently. Wait ${hoursLeft}h before nudging ${member.name} again.`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const updated = await this.prisma.flowMember.update({
      where: { id: memberId },
      data: { lastNudgedAt: now },
    });

    const owingMinor =
      member.shareKobo && member.shareKobo > member.paidKobo
        ? member.shareKobo - member.paidKobo
        : 0n;
    const waMeUrl = this.buildWaMeUrl(flow.slug, flow.title, flow.currency, member, owingMinor);

    await this.notifications
      .logWhatsAppNotification(member.contact ?? member.name, 'member_nudge')
      .catch(() => undefined);

    if (member.contact?.includes('@')) {
      const appUrl = (process.env.PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
      const flowUrl = `${appUrl}/f/${encodeURIComponent(flow.slug)}?s=link`;
      await this.notifications
        .enqueueTemplateEmail({
          recipientEmail: member.contact,
          template: 'member_nudge',
          subject: `Friendly reminder: ${flow.title}`,
          html: `<p>Hi ${escapeHtml(member.name)},</p><p>Friendly reminder regarding <strong>${escapeHtml(flow.title)}</strong>${owingMinor > 0n ? ` (remaining balance: ${escapeHtml(flow.currency)} ${escapeHtml(minorToMajorString(owingMinor))})` : ''}.</p><p><a href="${flowUrl}">Complete your contribution</a></p>`,
        })
        .catch(() => undefined);
    }

    return {
      memberId: updated.id,
      nudged: true,
      channel: member.contact?.includes('@') ? 'EMAIL_AND_WHATSAPP' : 'WHATSAPP_LINK',
      waMeUrl,
      nextNudgeAt: new Date(now.getTime() + NUDGE_COOLDOWN_MS).toISOString(),
    };
  }

  async getBulkNudgeList(flowId: string): Promise<BulkNudgeItemDto[]> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const pending = await this.prisma.flowMember.findMany({
      where: {
        flowId,
        status: { in: [MemberStatus.OWING, MemberStatus.PARTIAL] },
      },
      orderBy: { createdAt: 'asc' },
    });

    const nowMs = Date.now();
    return pending.map((m) => {
      const owingMinor =
        m.shareKobo && m.shareKobo > m.paidKobo ? m.shareKobo - m.paidKobo : 0n;
      const cooldownUntil = m.lastNudgedAt
        ? m.lastNudgedAt.getTime() + NUDGE_COOLDOWN_MS
        : null;
      const eligible = cooldownUntil === null || nowMs >= cooldownUntil;
      return {
        memberId: m.id,
        name: m.name,
        contact: m.contact,
        owingKobo: owingMinor.toString(),
        status: m.status,
        eligible,
        nextNudgeAt: cooldownUntil ? new Date(cooldownUntil).toISOString() : null,
        waMeUrl: this.buildWaMeUrl(flow.slug, flow.title, flow.currency, m, owingMinor),
      };
    });
  }

  private buildWaMeUrl(
    slug: string,
    title: string,
    currency: string,
    member: { name: string; contact: string | null },
    owingMinor: bigint,
  ): string {
    const appUrl = (process.env.PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
    const flowUrl = `${appUrl}/f/${encodeURIComponent(slug)}?s=wa`;
    const balanceLine =
      owingMinor > 0n ? ` (${currency} ${minorToMajorString(owingMinor)} remaining)` : '';
    const message = `Hi ${member.name}, gentle reminder for "${title}"${balanceLine}. Contribute safely here: ${flowUrl}`;

    const digits = (member.contact ?? '').replace(/[^0-9]/g, '');
    const normalizedPhone = digits.startsWith('0') && digits.length === 11
      ? `234${digits.slice(1)}`
      : digits;

    if (normalizedPhone.length >= 10) {
      return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }

  private getClearanceSecret(): string {
    return (
      process.env.CLEARANCE_SECRET?.trim() ||
      process.env.PAYEE_ENCRYPTION_KEY?.trim() ||
      'riveflow-dev-clearance-hmac'
    );
  }

  computeClearanceCode(memberId: string): string {
    const sig = createHmac('sha256', this.getClearanceSecret())
      .update(`clearance:${memberId}`)
      .digest('hex')
      .slice(0, 10)
      .toUpperCase();
    return `RVC-${sig}-${memberId}`;
  }

  verifyClearanceCode(code: string): string | null {
    const match = /^RVC-([A-F0-9]{10})-([0-9a-f-]{36})$/i.exec(code.trim());
    if (!match) return null;
    const providedSig = match[1].toUpperCase();
    const memberId = match[2];
    const expectedSig = createHmac('sha256', this.getClearanceSecret())
      .update(`clearance:${memberId}`)
      .digest('hex')
      .slice(0, 10)
      .toUpperCase();
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return memberId;
  }

  /**
   * Server-verified Split / Expected Member Portal lookup by SHA-256 hashed access token.
   */
  async getPublicMemberPortal(
    slug: string,
    rawToken: string,
  ): Promise<PublicMemberPortalDto> {
    const tokenHash = hashMemberToken(rawToken.trim());
    const member = await this.prisma.flowMember.findUnique({
      where: { accessTokenHash: tokenHash },
      include: {
        flow: {
          include: {
            payee: { select: { resolvedName: true, accountMasked: true } },
          },
        },
        contributions: {
          where: { status: 'SUCCESS' },
          orderBy: { paidAt: 'asc' },
          include: {
            ledgerEntries: {
              where: { kind: { in: [LedgerEntryKind.CONTRIBUTION, LedgerEntryKind.CASH_RECORDED] } },
              take: 1,
            },
          },
        },
      },
    });

    if (!member || member.flow.slug !== slug || member.flow.status === FlowStatus.DRAFT) {
      throw new NotFoundException({
        code: 'MEMBER_LINK_INVALID',
        message: 'This personal link is expired or rotated. Ask the organiser for a new link.',
      });
    }

    const share = member.shareKobo ?? 0n;
    const remaining = share > member.paidKobo ? share - member.paidKobo : 0n;
    const isCleared =
      member.status === MemberStatus.CLEARED || member.status === MemberStatus.OVERPAID;

    return {
      flowId: member.flow.id,
      flowSlug: member.flow.slug,
      flowTitle: member.flow.title,
      flowType: member.flow.type,
      flowStatus: member.flow.status,
      currency: member.flow.currency,
      acceptedPaymentCurrencies: member.flow.acceptedPaymentCurrencies,
      deadlineAt: member.flow.deadlineAt ? member.flow.deadlineAt.toISOString() : null,
      payeeName: member.flow.payee?.resolvedName ?? null,
      payeeMasked: member.flow.payee?.accountMasked ?? null,
      memberId: member.id,
      memberName: member.name,
      shareKobo: member.shareKobo !== null ? member.shareKobo.toString() : null,
      paidKobo: member.paidKobo.toString(),
      remainingKobo: remaining.toString(),
      status: member.status,
      clearanceCode: isCleared ? this.computeClearanceCode(member.id) : null,
      timeline: member.contributions.map((c) => ({
        contributionId: c.id,
        reference: c.reference,
        receiptCode: c.receiptCode,
        kind: c.ledgerEntries[0]?.kind ?? LedgerEntryKind.CONTRIBUTION,
        amountKobo: c.amountKobo.toString(),
        paidAt: (c.paidAt ?? c.createdAt).toISOString(),
      })),
    };
  }

  /**
   * Public Clearance Certificate verification (/c/[code]).
   */
  async getPublicClearanceCertificate(code: string): Promise<PublicClearanceDto> {
    const memberId = this.verifyClearanceCode(code);
    if (!memberId) {
      throw new NotFoundException({
        code: 'CLEARANCE_NOT_FOUND',
        message: 'Clearance certificate not found or invalid.',
      });
    }

    const member = await this.prisma.flowMember.findUnique({
      where: { id: memberId },
      include: {
        flow: {
          include: {
            owner: { select: { displayName: true } },
            payee: { select: { resolvedName: true, accountMasked: true } },
          },
        },
        contributions: {
          where: { status: 'SUCCESS' },
          orderBy: { paidAt: 'desc' },
          take: 1,
        },
      },
    });

    if (
      !member ||
      member.flow.status === FlowStatus.DRAFT ||
      (member.status !== MemberStatus.CLEARED && member.status !== MemberStatus.OVERPAID)
    ) {
      throw new NotFoundException({
        code: 'CLEARANCE_NOT_FOUND',
        message: 'Clearance certificate not available.',
      });
    }

    const latestPaid = member.contributions[0]?.paidAt ?? member.updatedAt;

    return {
      code: this.computeClearanceCode(member.id),
      memberName: member.name,
      status: member.status,
      flowTitle: member.flow.title,
      flowSlug: member.flow.slug,
      currency: member.flow.currency,
      shareKobo: member.shareKobo !== null ? member.shareKobo.toString() : null,
      paidKobo: member.paidKobo.toString(),
      organiserName: member.flow.owner.displayName,
      payeeName: member.flow.payee?.resolvedName ?? null,
      payeeMasked: member.flow.payee?.accountMasked ?? null,
      clearedAt: latestPaid.toISOString(),
    };
  }
}
