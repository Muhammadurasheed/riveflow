import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MemberStatus } from '@prisma/client';
import {
  IsBoolean,
  IsNumberString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ParseMemberListDto {
  @ApiProperty({ example: 'Ade 08012345678 5000\nAmina amina@example.com 10000' })
  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  text!: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  requireShare?: boolean;
}

export class CsvCommitDto {
  @ApiProperty({ example: 'imp_8f7a1b2c...' })
  @IsString()
  @MinLength(8)
  importToken!: string;
}

export class AddMemberDto {
  @ApiProperty({ example: 'Chinedu Okafor' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ example: '+2348012345678' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  contact?: string;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  @MaxLength(6)
  expectedCurrency?: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2500000' })
  @IsOptional()
  @IsNumberString({ no_symbols: true })
  shareKobo?: string | null;
}

export class UpdateMemberDto {
  @ApiPropertyOptional({ example: 'Chinedu Okafor' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: '3000000' })
  @IsOptional()
  @IsNumberString({ no_symbols: true })
  shareKobo?: string | null;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  excused?: boolean;
}

export class MemberResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  contact!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  expectedCurrency!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  shareKobo!: string | null;

  @ApiProperty()
  paidKobo!: string;

  @ApiProperty({ enum: MemberStatus })
  status!: MemberStatus;

  @ApiPropertyOptional({ description: 'Returned ONLY once upon creation or token rotation' })
  personalToken?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  lastNudgedAt?: string | null;
}

export class NudgeMemberResponseDto {
  @ApiProperty()
  memberId!: string;

  @ApiProperty()
  nudged!: boolean;

  @ApiProperty({ example: 'WHATSAPP_LINK' })
  channel!: string;

  @ApiProperty()
  waMeUrl!: string;

  @ApiProperty()
  nextNudgeAt!: string;
}

export class BulkNudgeItemDto {
  @ApiProperty()
  memberId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  contact!: string | null;

  @ApiProperty()
  owingKobo!: string;

  @ApiProperty({ enum: MemberStatus })
  status!: MemberStatus;

  @ApiProperty()
  eligible!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  nextNudgeAt!: string | null;

  @ApiProperty()
  waMeUrl!: string;
}
