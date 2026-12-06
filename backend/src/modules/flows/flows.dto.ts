import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DeadlinePolicy,
  FeePayer,
  FlowCategory,
  FlowRole,
  FlowStatus,
  FlowType,
  LedgerVisibility,
  OverTargetPolicy,
  PayeeKind,
} from '@prisma/client';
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
