import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContributionSource, IdentityMode } from '@prisma/client';
import { IsEmail, IsIn, MaxLength } from 'class-validator';

export class RequestMagicLinkDto {
  @ApiProperty({ example: 'tunde@example.com' })
  @IsEmail()
  @MaxLength(120)
  email!: string;
}

export class MagicLinkAckDto {
  @ApiProperty({ example: true })
  sent!: boolean;
}

export class MeContributionItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  reference!: string;

  @ApiProperty()
  receiptCode!: string;

  @ApiProperty()
  flowTitle!: string;

  @ApiProperty()
  flowSlug!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  paymentCurrency!: string;

  @ApiProperty()
  amountKobo!: string;

  @ApiProperty({ enum: ContributionSource })
  source!: ContributionSource;

  @ApiProperty({ enum: IdentityMode })
  identityMode!: IdentityMode;

  @ApiProperty()
  amountHidden!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  message!: string | null;

  @ApiProperty()
  paidAt!: string;
}

export class MeHistoryResponseDto {
  @ApiProperty()
  email!: string;

  @ApiProperty()
  count!: number;

  @ApiProperty({ type: [MeContributionItemDto] })
  items!: MeContributionItemDto[];
}

export class AnonymizeMeDto {
  @ApiProperty({ example: 'DELETE_MY_DATA' })
  @IsIn(['DELETE_MY_DATA'])
  confirmation!: 'DELETE_MY_DATA';
}

export class AnonymizeMeResponseDto {
  @ApiProperty({ example: true })
  anonymized!: boolean;

  @ApiProperty({ example: 4 })
  recordsUpdated!: number;
}
