import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KycTier, Payee, PayeeRail, UserRole } from '@prisma/client';
import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';
import {
  encryptAccountNumber,
  maskAccountNumber,
} from '../../common/crypto/account-cipher';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';

export class ResolvePayeeDto {
  @ApiProperty({ enum: PayeeRail, example: PayeeRail.BANK_ACCOUNT })
  @IsEnum(PayeeRail)
  rail!: PayeeRail;

  @ApiProperty({ example: 'NG' })
  @IsString()
  @MinLength(2)
  @MaxLength(4)
  countryCode!: string;

  @ApiProperty({ example: 'NGN' })
  @IsString()
  @MinLength(3)
  @MaxLength(4)
  currency!: string;

  @ApiProperty({ example: '058' })
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  bankCode!: string;

  @ApiProperty({ example: '0123456789' })
  @IsString()
  @MinLength(6)
  @MaxLength(24)
  accountNumber!: string;
}

export class PayeeResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiProperty({ enum: PayeeRail })
  rail!: PayeeRail;

  @ApiProperty()
  countryCode!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  bankCode!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  bankName!: string | null;

  @ApiProperty({ example: '••••6789' })
  accountMasked!: string;

  @ApiProperty({ example: 'LUTH FINANCE OFFICE' })
  resolvedName!: string;

  @ApiProperty({ example: 'MATCH' })
  nameMatchStatus!: string;

  @ApiProperty()
  verifiedAt!: string;
}

function serializePayee(payee: Payee): PayeeResponseDto {
  return {
    id: payee.id,
    flowId: payee.flowId,
    rail: payee.rail,
    countryCode: payee.countryCode,
    currency: payee.currency,
    bankCode: payee.bankCode,
    bankName: payee.bankName,
    accountMasked: payee.accountMasked,
    resolvedName: payee.resolvedName,
    nameMatchStatus: payee.nameMatchStatus,
    verifiedAt: payee.verifiedAt.toISOString(),
  };
}

export class InstitutionDirectoryItemDto {
  @ApiProperty({ example: 'OPay Digital Services Limited (OPay)' })
  name!: string;

  @ApiProperty({ example: 'opay' })
  slug!: string;

  @ApiProperty({ example: '999992' })
  code!: string;

  @ApiProperty({ example: 'NG' })
  country!: string;

  @ApiProperty({ enum: ['BANK', 'MFB', 'MOBILE_MONEY'], example: 'MFB' })
  kind!: 'BANK' | 'MFB' | 'MOBILE_MONEY';
}

const MFB_OR_DIGITAL_REGEX =
  /microfinance|\bmfb\b|opay|paycom|kuda|moniepoint|palmpay|carbon|vfd|rubies|eyowo|fairmoney|mint|sparkle|brass|gomoney|alat/i;

const DIRECTORY_CACHE_TTL_MS = 30 * 60 * 1000;

@Injectable()
export class PayeesService {
  private readonly directoryCache = new Map<
    string,
    { items: InstitutionDirectoryItemDto[]; expiresAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async listBanks(countryCode = 'NG'): Promise<InstitutionDirectoryItemDto[]> {
    const cc = countryCode.trim().toUpperCase() || 'NG';
    const cacheKey = `bank:${cc}`;
    const cached = this.directoryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    const raw = await this.payments.listBanks(cc);
    const items: InstitutionDirectoryItemDto[] = raw
      .map((item) => ({
        name: item.name.trim(),
        slug: item.slug,
        code: item.code,
        country: item.country || cc,
        kind: (MFB_OR_DIGITAL_REGEX.test(item.name) ? 'MFB' : 'BANK') as 'MFB' | 'BANK',
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    this.directoryCache.set(cacheKey, {
      items,
      expiresAt: Date.now() + DIRECTORY_CACHE_TTL_MS,
    });
    return items;
  }

  async listMobileMoney(countryCode = 'KE'): Promise<InstitutionDirectoryItemDto[]> {
    const cc = countryCode.trim().toUpperCase() || 'KE';
    const cacheKey = `momo:${cc}`;
    const cached = this.directoryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.items;
    }

    const raw = await this.payments.listMobileMoney(cc);
    const items: InstitutionDirectoryItemDto[] = raw
      .map((item) => ({
        name: item.name.trim(),
        slug: item.slug,
        code: item.code,
        country: item.country || cc,
        kind: 'MOBILE_MONEY' as const,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    this.directoryCache.set(cacheKey, {
      items,
      expiresAt: Date.now() + DIRECTORY_CACHE_TTL_MS,
    });
    return items;
  }

  async getForFlow(flowId: string): Promise<PayeeResponseDto | null> {
    const payee = await this.prisma.payee.findUnique({ where: { flowId } });
    return payee ? serializePayee(payee) : null;
  }

  async resolveAndSave(
    flowId: string,
    actorId: string,
    actorRole: UserRole,
    actorDisplayName: string,
    dto: ResolvePayeeDto,
  ): Promise<PayeeResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    if (flow.firstPaymentAt && actorRole !== UserRole.ADMIN) {
      throw new ForbiddenException({
        code: 'PAYEE_LOCKED_AFTER_PAYMENT',
        message: 'Payee changes after the first payment require Rive Ops review.',
      });
    }

    if (flow.status === 'CLOSED') {
      throw new ConflictException({
        code: 'FLOW_CLOSED',
        message: 'Closed Flows cannot change their payee.',
      });
    }

    const resolved =
      dto.rail === PayeeRail.MOBILE_MONEY
        ? await this.payments.resolveMobileMoney(dto.bankCode, dto.accountNumber, dto.currency)
        : await this.payments.resolveBankAccount(dto.bankCode, dto.accountNumber, dto.currency);

    const encSecret = process.env.PAYEE_ENCRYPTION_KEY ?? '';
    const accountNumberEnc = encryptAccountNumber(resolved.accountNumber, encSecret);
    const accountMasked = maskAccountNumber(resolved.accountNumber);

    const normalizedResolved = resolved.accountName.toLowerCase();
    const actorTokens = actorDisplayName
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const nameMatchStatus = actorTokens.some((t) => normalizedResolved.includes(t))
      ? 'MATCH'
      : 'THIRD_PARTY';

    const saved = await this.prisma.$transaction(async (tx) => {
      const payee = await tx.payee.upsert({
        where: { flowId },
        create: {
          flowId,
          rail: dto.rail,
          countryCode: dto.countryCode.toUpperCase(),
          currency: dto.currency.toUpperCase(),
          bankCode: resolved.bankCode,
          bankName: resolved.bankName,
          accountNumberEnc,
          accountMasked,
          resolvedName: resolved.accountName,
          nameMatchStatus,
        },
        update: {
          rail: dto.rail,
          countryCode: dto.countryCode.toUpperCase(),
          currency: dto.currency.toUpperCase(),
          bankCode: resolved.bankCode,
          bankName: resolved.bankName,
          accountNumberEnc,
          accountMasked,
          resolvedName: resolved.accountName,
          nameMatchStatus,
          verifiedAt: new Date(),
        },
      });

      await tx.user.updateMany({
        where: { id: actorId, kycTier: KycTier.TIER_0 },
        data: { kycTier: KycTier.TIER_1 },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'PAYEE_RESOLVED',
          entity: 'Payee',
          entityId: payee.id,
          after: {
            flowId,
            resolvedName: payee.resolvedName,
            accountMasked: payee.accountMasked,
            nameMatchStatus,
          },
        },
      });

      return payee;
    });

    return serializePayee(saved);
  }
}
