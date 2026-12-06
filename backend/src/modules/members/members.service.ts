import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FlowMember, FlowType, MemberStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { hashMemberToken } from '../../common/crypto/account-cipher';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import {
  AddMemberDto,
  MemberResponseDto,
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
    ...(rawToken ? { personalToken: rawToken } : {}),
  };
}

@Injectable()
export class MembersService {
  private readonly fallbackImportCache = new Map<string, ParsedRosterRow[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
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
}
