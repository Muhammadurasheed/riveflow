import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  PledgeStatus,
  SettlementStatus,
} from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class QuoteContributionDto {
  @ApiProperty({ example: '1000000', description: 'Contribution amount toward Flow in target minor units' })
  @IsString()
  @Matches(/^[1-9][0-9]*$/, { message: 'amountKobo must be a positive integer string.' })
  amountKobo!: string;

  @ApiProperty({ example: 'NGN' })
  @IsString()
  @MinLength(3)
  @MaxLength(6)
  paymentCurrency!: string;
}

export class QuoteContributionResponseDto {
  @ApiProperty({ example: 'NGN' })
  flowCurrency!: string;

  @ApiProperty({ example: 'USD' })
  paymentCurrency!: string;

  @ApiProperty({ example: '1000000' })
  flowAmountMinor!: string;

  @ApiProperty({ example: '15000' })
  koraFeeMinor!: string;

  @ApiProperty({ example: '15000' })
  riveFeeMinor!: string;

  @ApiProperty({ example: '30000' })
  totalFeeMinor!: string;

  @ApiProperty({ example: '1030000' })
  contributorPaysMinor!: string;

  @ApiProperty({ example: '1000000' })
  organiserReceivesMinor!: string;

  @ApiProperty({ example: '652' })
  chargeAmountSourceMinor!: string;

  @ApiProperty({ example: 'USD' })
  chargeCurrency!: string;

  @ApiProperty({ example: '1580' })
  fxRate!: string;

  @ApiProperty({ example: true })
  fxIsIndicative!: boolean;

  @ApiProperty({ example: true })
  dccSupported!: boolean;
}

export class CreateContributionDto {
  @ApiProperty({ example: '1000000', description: 'Base contribution amount in Flow target minor units' })
  @IsString()
  @Matches(/^[1-9][0-9]*$/, { message: 'amountKobo must be a positive integer string.' })
  amountKobo!: string;

  @ApiPropertyOptional({ example: 'NGN' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(6)
  paymentCurrency?: string;

  @ApiProperty({ example: 'tunde@example.com' })
  @IsEmail()
  @MaxLength(120)
  contributorEmail!: string;

  @ApiProperty({ example: 'Tunde Adeyemi' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName!: string;

  @ApiProperty({ enum: IdentityMode, example: IdentityMode.PUBLIC_NAME })
  @IsEnum(IdentityMode)
  identityMode!: IdentityMode;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  amountHidden?: boolean;

  @ApiPropertyOptional({ example: 'Wishing the family the very best!' })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  message?: string;

  @ApiPropertyOptional({ example: '1234' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  passcode?: string;

  @ApiPropertyOptional({ description: 'Personal member token from /f/[slug]/m/[token]' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  memberToken?: string;

  @ApiPropertyOptional({ enum: ['wa', 'qr', 'flyer', 'link'], example: 'wa' })
  @IsOptional()
  @IsIn(['wa', 'qr', 'flyer', 'link'])
  attributionSource?: 'wa' | 'qr' | 'flyer' | 'link';

  @ApiPropertyOptional({ example: 'https://riveflow.live/f/party-dec-7f3a9b2c/receipt' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(300)
  redirectUrl?: string;
}

export class KoraCustomerDto {
  @ApiProperty({ example: 'Tunde Adeyemi' })
  name!: string;

  @ApiProperty({ example: 'tunde@example.com' })
  email!: string;
}

export class PublicFlowOwnerDto {
  @ApiProperty({ example: 'Rasheed Yekini' })
  displayName!: string;

  @ApiProperty({ enum: KycTier })
  kycTier!: KycTier;
}

export class KoraPublicInitConfigDto {
  @ApiProperty()
  key!: string;

  @ApiProperty()
  reference!: string;

  @ApiProperty()
  amount!: number;

  @ApiProperty()
  currency!: string;

  @ApiPropertyOptional()
  paymentCurrency?: string;

  @ApiPropertyOptional()
  settlementCurrency?: string;

  @ApiProperty()
  merchantBearsCost!: boolean;

  @ApiProperty({ type: [String] })
  channels!: string[];

  @ApiProperty()
  narration!: string;

  @ApiProperty()
  redirectUrl!: string;

  @ApiProperty()
  notificationUrl!: string;

  @ApiProperty({ type: KoraCustomerDto })
  customer!: KoraCustomerDto;
}

export class CreateContributionResponseDto {
  @ApiProperty({ example: 'RF-7F3A9B2C1D' })
  reference!: string;

  @ApiProperty({ example: 'RVR-A1B2C3D4' })
  receiptCode!: string;

  @ApiProperty({ example: 'https://checkout.korapay.com/pay/...' })
  checkoutUrl!: string;

  @ApiProperty({ type: KoraPublicInitConfigDto })
  publicConfig!: KoraPublicInitConfigDto;

  @ApiProperty({ type: QuoteContributionResponseDto })
  pricing!: QuoteContributionResponseDto;
}

export class PublicContributionStatusDto {
  @ApiProperty({ example: 'RF-7F3A9B2C1D' })
  reference!: string;

  @ApiProperty({ enum: ContributionStatus })
  status!: ContributionStatus;

  @ApiProperty({ enum: SettlementStatus })
  settlementStatus!: SettlementStatus;

  @ApiProperty({ example: '1000000' })
  amountKobo!: string;

  @ApiProperty({ example: 'NGN' })
  currency!: string;

  @ApiProperty({ example: 'NGN' })
  paymentCurrency!: string;

  @ApiProperty({ example: 'RVR-A1B2C3D4' })
  receiptCode!: string;

  @ApiProperty({ example: 'party-dec-7f3a9b2c' })
  flowSlug!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  paidAt!: string | null;
}

export class PublicReceiptVerifyDto {
  @ApiProperty()
  receiptCode!: string;

  @ApiProperty()
  reference!: string;

  @ApiProperty({ enum: ContributionStatus })
  status!: ContributionStatus;

  @ApiProperty({ enum: ContributionSource })
  source!: ContributionSource;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  paymentCurrency!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  paymentChannel!: string | null;

  @ApiProperty()
  displayName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  amountKobo!: string | null;

  @ApiProperty()
  isAnonymous!: boolean;

  @ApiProperty()
  amountHidden!: boolean;

  @ApiProperty()
  flowTitle!: string;

  @ApiProperty()
  flowSlug!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeName!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeMasked!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  paidAt!: string | null;
}

export class PublicPayeeSummaryDto {
  @ApiProperty({ enum: PayeeRail })
  rail!: PayeeRail;

  @ApiProperty()
  currency!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  bankName!: string | null;

  @ApiProperty()
  accountMasked!: string;

  @ApiProperty()
  resolvedName!: string;

  @ApiProperty()
  nameMatchStatus!: string;

  @ApiProperty()
  verifiedAt!: string;
}

export class PublicFeedContributionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  receiptCode!: string;

  @ApiProperty()
  displayName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  amountKobo!: string | null;

  @ApiProperty()
  isAnonymous!: boolean;

  @ApiProperty()
  amountHidden!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  message!: string | null;

  @ApiProperty({ enum: ContributionSource })
  source!: ContributionSource;

  @ApiProperty()
  paidAt!: string;
}

export class PublicFlowUpdateDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ type: [String] })
  imageUrls!: string[];

  @ApiProperty()
  isSystem!: boolean;

  @ApiProperty()
  isDeleted!: boolean;

  @ApiProperty()
  createdAt!: string;
}

export class PublicRosterItemDto {
  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: MemberStatus })
  status!: MemberStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  shareKobo!: string | null;

  @ApiProperty()
  paidKobo!: string;
}

export class PublicPayoutItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  amountKobo!: string;

  @ApiProperty()
  purpose!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  paidAt!: string | null;
}

export class PublicFlowDto {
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
  contributorCount!: number;

  @ApiProperty({ type: PublicFlowOwnerDto })
  owner!: PublicFlowOwnerDto;

  @ApiPropertyOptional({ type: PublicPayeeSummaryDto, nullable: true })
  payee!: PublicPayeeSummaryDto | null;

  @ApiProperty({ type: [PublicFeedContributionDto] })
  contributions!: PublicFeedContributionDto[];

  @ApiProperty({ type: [PublicFlowUpdateDto] })
  updates!: PublicFlowUpdateDto[];

  @ApiProperty({ type: [PublicPayoutItemDto] })
  payouts!: PublicPayoutItemDto[];

  @ApiProperty({ type: [PublicRosterItemDto] })
  roster!: PublicRosterItemDto[];

  @ApiProperty()
  createdAt!: string;
}

export class CreatePledgeDto {
  @ApiProperty({ example: 'Kemi Adeleke' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiProperty({ example: 'kemi@example.com' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  contact!: string;

  @ApiProperty({ example: '1500000', description: 'Promised amount in minor units (base-10 string)' })
  @IsString()
  @Matches(/^[1-9][0-9]*$/, { message: 'amountKobo must be a positive integer string.' })
  amountKobo!: string;

  @ApiProperty({ example: '2026-12-20T12:00:00.000Z' })
  @IsDateString()
  promisedFor!: string;
}

export class UpdatePledgeStatusDto {
  @ApiProperty({ enum: PledgeStatus, example: PledgeStatus.FULFILLED })
  @IsEnum(PledgeStatus)
  status!: PledgeStatus;
}

export class PledgeResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  contact!: string;

  @ApiProperty()
  amountKobo!: string;

  @ApiProperty()
  promisedFor!: string;

  @ApiProperty({ enum: PledgeStatus })
  status!: PledgeStatus;

  @ApiProperty()
  createdAt!: string;
}
