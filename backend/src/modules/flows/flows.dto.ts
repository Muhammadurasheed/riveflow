import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ContributionSource,
  ContributionStatus,
  DeadlinePolicy,
  FeePayer,
  FlowCategory,
  FlowRole,
  FlowStatus,
  FlowType,
  IdentityMode,
  LedgerVisibility,
  OverTargetPolicy,
  PayeeKind,
  SettlementStatus,
} from '@prisma/client';
import { PayeeResponseDto } from '../payees/payees.service';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateFlowDto {
  @ApiPropertyOptional({ enum: FlowType, example: FlowType.POOL })
  @IsOptional()
  @IsEnum(FlowType)
  type?: FlowType;

  @ApiPropertyOptional({ enum: FlowCategory, example: FlowCategory.FAMILY })
  @IsOptional()
  @IsEnum(FlowCategory)
  category?: FlowCategory;

  @ApiPropertyOptional({ example: 'End-of-year family reunion' })
  @IsOptional()
  @IsString()
  @MaxLength(70)
  title?: string;
}

export class UpdateFlowDto {
  @ApiPropertyOptional({ enum: FlowType })
  @IsOptional()
  @IsEnum(FlowType)
  type?: FlowType;

  @ApiPropertyOptional({ enum: FlowCategory })
  @IsOptional()
  @IsEnum(FlowCategory)
  category?: FlowCategory;

  @ApiPropertyOptional({ example: 'End-of-year family dinner' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(70)
  title?: string;

  @ApiPropertyOptional({ example: 'Bringing everyone together in Lagos this December.' })
  @IsOptional()
  @IsString()
  @MaxLength(1200)
  story?: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '/images/i10-cover-family.webp' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImageUrl?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  galleryUrls?: string[];

  @ApiPropertyOptional({ example: 'NGN' })
  @IsOptional()
  @IsString()
  @MaxLength(6)
  currency?: string;

  @ApiPropertyOptional({ type: [String], example: ['NGN', 'USD', 'GHS', 'KES'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptedPaymentCurrencies?: string[];

  @ApiPropertyOptional({ type: String, nullable: true, example: '50000000', description: 'BigInt minor units as base-10 string' })
  @IsOptional()
  @IsNumberString({ no_symbols: true })
  targetKobo?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2026-12-28T23:59:59.000Z' })
  @IsOptional()
  @IsDateString()
  deadlineAt?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2026-12-28T23:59:59.000Z' })
  @IsOptional()
  @IsDateString()
  payoutLockedUntil?: string | null;

  @ApiPropertyOptional({ enum: DeadlinePolicy })
  @IsOptional()
  @IsEnum(DeadlinePolicy)
  deadlinePolicy?: DeadlinePolicy;

  @ApiPropertyOptional({ enum: OverTargetPolicy })
  @IsOptional()
  @IsEnum(OverTargetPolicy)
  overTargetPolicy?: OverTargetPolicy;

  @ApiPropertyOptional({ example: '50000' })
  @IsOptional()
  @IsNumberString({ no_symbols: true })
  minContributionKobo?: string;

  @ApiPropertyOptional({ type: [Number], example: [200000, 500000, 1000000] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsInt({ each: true })
  @Min(100, { each: true })
  suggestedAmounts?: number[];

  @ApiPropertyOptional({ enum: FeePayer })
  @IsOptional()
  @IsEnum(FeePayer)
  feePayer?: FeePayer;

  @ApiPropertyOptional({ enum: LedgerVisibility })
  @IsOptional()
  @IsEnum(LedgerVisibility)
  ledgerVisibility?: LedgerVisibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showRoster?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showMessages?: boolean;

  @ApiPropertyOptional({ enum: PayeeKind })
  @IsOptional()
  @IsEnum(PayeeKind)
  payeeKind?: PayeeKind;

  @ApiPropertyOptional({ type: String, nullable: true, example: '123456', description: 'Optional 6-char passcode (hashed on server)' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  passcode?: string | null;
}

export class InviteCollaboratorDto {
  @ApiProperty({ example: 'amaka@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: [FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER], example: FlowRole.CO_SIGNER })
  @IsEnum(FlowRole)
  role!: FlowRole;
}

export class FlowResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty({ enum: FlowType })
  type!: FlowType;

  @ApiProperty({ enum: FlowCategory })
  category!: FlowCategory;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  story!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  coverImageUrl!: string | null;

  @ApiProperty({ type: [String] })
  galleryUrls!: string[];

  @ApiProperty()
  currency!: string;

  @ApiProperty({ type: [String] })
  acceptedPaymentCurrencies!: string[];

  @ApiPropertyOptional({ type: String, nullable: true })
  targetKobo!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  deadlineAt!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  payoutLockedUntil!: string | null;

  @ApiProperty({ enum: DeadlinePolicy })
  deadlinePolicy!: DeadlinePolicy;

  @ApiProperty({ enum: FlowStatus })
  status!: FlowStatus;

  @ApiProperty({ enum: OverTargetPolicy })
  overTargetPolicy!: OverTargetPolicy;

  @ApiProperty()
  minContributionKobo!: string;

  @ApiProperty({ type: [Number] })
  suggestedAmounts!: number[];

  @ApiProperty({ enum: FeePayer })
  feePayer!: FeePayer;

  @ApiProperty({ enum: LedgerVisibility })
  ledgerVisibility!: LedgerVisibility;

  @ApiProperty()
  showRoster!: boolean;

  @ApiProperty()
  showMessages!: boolean;

  @ApiProperty({ enum: PayeeKind })
  payeeKind!: PayeeKind;

  @ApiProperty()
  hasPasscode!: boolean;

  @ApiProperty()
  raisedKobo!: string;

  @ApiProperty()
  cashRecordedKobo!: string;

  @ApiProperty()
  releasedKobo!: string;

  @ApiProperty()
  settledAvailableKobo!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  firstPaymentAt!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;
}

export class UpdateCollaboratorRoleDto {
  @ApiProperty({ enum: [FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER], example: FlowRole.CO_ORGANISER })
  @IsEnum(FlowRole)
  role!: FlowRole;
}

export class FlowCollaboratorDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  userId!: string | null;

  @ApiProperty()
  inviteEmail!: string;

  @ApiProperty({ enum: FlowRole })
  role!: FlowRole;

  @ApiPropertyOptional({ type: String, nullable: true })
  acceptedAt!: string | null;

  @ApiProperty()
  createdAt!: string;
}

export class FlowAttributionStatDto {
  @ApiProperty({ example: 'wa' })
  source!: string;

  @ApiProperty({ example: 12 })
  count!: number;

  @ApiProperty({ example: '2400000' })
  totalKobo!: string;
}

export class FlowOverviewDto {
  @ApiProperty({ type: FlowResponseDto })
  flow!: FlowResponseDto;

  @ApiProperty()
  confirmedCount!: number;

  @ApiProperty()
  pledgedCount!: number;

  @ApiProperty()
  pledgedTotalKobo!: string;

  @ApiProperty()
  cashCount!: number;

  @ApiProperty()
  pendingSettlementKobo!: string;

  @ApiProperty()
  availableToDisburseKobo!: string;

  @ApiProperty({ type: [FlowAttributionStatDto] })
  attribution!: FlowAttributionStatDto[];

  @ApiProperty({ type: [FlowCollaboratorDto] })
  collaborators!: FlowCollaboratorDto[];

  @ApiPropertyOptional({ type: PayeeResponseDto, nullable: true })
  payee!: PayeeResponseDto | null;
}

export class OrganiserContributionItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  reference!: string;

  @ApiProperty()
  receiptCode!: string;

  @ApiProperty()
  displayName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  email!: string | null;

  @ApiProperty()
  amountKobo!: string;

  @ApiProperty()
  feeKobo!: string;

  @ApiProperty()
  netKobo!: string;

  @ApiProperty()
  paymentCurrency!: string;

  @ApiProperty({ enum: ContributionSource })
  source!: ContributionSource;

  @ApiProperty({ enum: ContributionStatus })
  status!: ContributionStatus;

  @ApiProperty({ enum: SettlementStatus })
  settlementStatus!: SettlementStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  paymentChannel!: string | null;

  @ApiProperty({ enum: IdentityMode })
  identityMode!: IdentityMode;

  @ApiProperty()
  amountHidden!: boolean;

  @ApiProperty()
  isAnonymous!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  message!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  attributionSource!: string | null;

  @ApiProperty()
  amountMismatchFlag!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  paidAt!: string | null;

  @ApiProperty()
  createdAt!: string;
}

export class OrganiserContributionsPageDto {
  @ApiProperty({ type: [OrganiserContributionItemDto] })
  items!: OrganiserContributionItemDto[];

  @ApiPropertyOptional({ type: String, nullable: true })
  nextCursor!: string | null;
}
