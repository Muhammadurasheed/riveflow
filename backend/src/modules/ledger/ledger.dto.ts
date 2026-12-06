import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LedgerEntryKind, LedgerEntryType } from '@prisma/client';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength, Matches } from 'class-validator';

export class RecordCashDto {
  @ApiProperty({ example: '500000', description: 'Cash amount in minor units (base-10 string)' })
  @IsString()
  @Matches(/^[1-9][0-9]*$/, { message: 'amountKobo must be a positive integer string.' })
  amountKobo!: string;

  @ApiProperty({ example: 'Uncle Wale (Cash at venue)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  displayName!: string;

  @ApiPropertyOptional({ example: 'Handed over after Sunday meeting' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUUID()
  flowMemberId?: string | null;
}

export class ReverseCashDto {
  @ApiProperty({ example: 'Entered ₦50,000 instead of ₦5,000 by mistake' })
  @IsString()
  @MinLength(5)
  @MaxLength(240)
  reason!: string;
}

export class RecordCashResponseDto {
  @ApiProperty()
  contributionId!: string;

  @ApiProperty({ example: 'RVR-A1B2C3D4' })
  receiptCode!: string;

  @ApiProperty({ example: '500000' })
  cashRecordedKobo!: string;
}

export class ReverseCashResponseDto {
  @ApiProperty({ example: true })
  reversed!: boolean;

  @ApiProperty({ example: '0' })
  cashRecordedKobo!: string;
}

export class LedgerEntryResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  contributionId!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  payoutId!: string | null;

  @ApiProperty({ enum: LedgerEntryType })
  type!: LedgerEntryType;

  @ApiProperty({ enum: LedgerEntryKind })
  kind!: LedgerEntryKind;

  @ApiProperty({ example: '500000' })
  amountKobo!: string;

  @ApiProperty({ example: '1500000' })
  balanceAfterKobo!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty()
  createdAt!: string;
}
