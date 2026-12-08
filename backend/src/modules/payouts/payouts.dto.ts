import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  KycTier,
  PayoutSagaState,
  PayoutStatus,
} from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PayeeResponseDto } from '../payees/payees.service';

export class RequestPayoutDto {
  @ApiProperty({ example: '1000000', description: 'Payout amount in minor units (base-10 string)' })
  @IsString()
  @Matches(/^[1-9][0-9]*$/, { message: 'amountKobo must be a positive integer string.' })
  amountKobo!: string;

  @ApiProperty({ example: 'Deposit for hospital theatre booking' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  purpose!: string;

  @ApiProperty({ example: '2580', description: 'Organiser 4-digit Payout Transaction PIN' })
  @IsString()
  @Matches(/^\d{4}$/, { message: 'Enter your 4-digit Payout PIN.' })
  payoutPin!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-12-28T23:59:59.000Z',
    description: 'Optional future release timestamp',
  })
  @IsOptional()
  @IsDateString()
  scheduledFor?: string | null;

  @ApiPropertyOptional({ type: [String], example: [] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  proofDocumentIds?: string[];
}

export class ExecutePayoutDto {
  @ApiPropertyOptional({
    example: false,
    description: 'Dev-only crash simulation flag (requires NODE_ENV !== production & ENABLE_DEMO_CRASH_HARNESS=true)',
  })
  @IsOptional()
  @IsBoolean()
  simulateCrashAfterTransfer?: boolean;

  @ApiPropertyOptional({
    example: '2580',
    description: 'Organiser 4-digit Payout PIN (required for organiser self-execution)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}$/, { message: 'Payout PIN must be 4 digits.' })
  payoutPin?: string;
}

export class PayoutRequestResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  payeeId!: string;

  @ApiProperty()
  amountKobo!: string;

  @ApiProperty()
  feeKobo!: string;

  @ApiProperty()
  purpose!: string;

  @ApiProperty({ type: [String] })
  proofDocumentIds!: string[];

  @ApiProperty({ enum: PayoutStatus })
  status!: PayoutStatus;

  @ApiPropertyOptional({ enum: PayoutSagaState, nullable: true })
  sagaState!: PayoutSagaState | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  koraPayoutRef!: string | null;

  @ApiProperty()
  idempotencyKey!: string;

  @ApiProperty()
  requestedById!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  approvedById!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  cosignedById!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  failureReason!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  scheduledFor!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  paidAt!: string | null;
}

export class FlowPayoutsOverviewDto {
  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  flowTitle!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  raisedKobo!: string;

  @ApiProperty()
  pendingSettlementKobo!: string;

  @ApiProperty()
  settledAvailableKobo!: string;

  @ApiProperty()
  releasedKobo!: string;

  @ApiProperty()
  availableToDisburseKobo!: string;

  @ApiProperty()
  hasCosigner!: boolean;

  @ApiProperty({ enum: KycTier })
  ownerKycTier!: KycTier;

  @ApiProperty()
  crashHarnessEnabled!: boolean;

  @ApiProperty()
  hasPayoutPin!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  payoutLockedUntil!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  flowDeadlineAt!: string | null;

  @ApiPropertyOptional({ type: PayeeResponseDto, nullable: true })
  payee!: PayeeResponseDto | null;

  @ApiProperty({ type: [PayoutRequestResponseDto] })
  payouts!: PayoutRequestResponseDto[];
}

export class PublicPayoutVerifyDto {
  @ApiProperty()
  payoutId!: string;

  @ApiProperty()
  flowSlug!: string;

  @ApiProperty()
  flowTitle!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  amountKobo!: string;

  @ApiProperty()
  purpose!: string;

  @ApiProperty({ enum: PayoutStatus })
  status!: PayoutStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  koraPayoutRef!: string | null;

  @ApiProperty()
  payeeName!: string;

  @ApiProperty()
  payeeMasked!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeBank!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  paidAt!: string | null;
}

export class RecoveryRunResultDto {
  @ApiProperty()
  scanned!: number;

  @ApiProperty()
  completed!: number;

  @ApiProperty()
  compensated!: number;

  @ApiProperty()
  stillProcessing!: number;
}
