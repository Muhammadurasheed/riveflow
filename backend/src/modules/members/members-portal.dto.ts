import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  FlowStatus,
  FlowType,
  LedgerEntryKind,
  MemberStatus,
} from '@prisma/client';

export class PublicMemberTimelineItemDto {
  @ApiProperty()
  contributionId!: string;

  @ApiProperty()
  reference!: string;

  @ApiProperty()
  receiptCode!: string;

  @ApiProperty({ enum: LedgerEntryKind })
  kind!: LedgerEntryKind;

  @ApiProperty()
  amountKobo!: string;

  @ApiProperty()
  paidAt!: string;
}

export class PublicMemberPortalDto {
  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  flowSlug!: string;

  @ApiProperty()
  flowTitle!: string;

  @ApiProperty({ enum: FlowType })
  flowType!: FlowType;

  @ApiProperty({ enum: FlowStatus })
  flowStatus!: FlowStatus;

  @ApiProperty()
  currency!: string;

  @ApiProperty({ type: [String] })
  acceptedPaymentCurrencies!: string[];

  @ApiPropertyOptional({ type: String, nullable: true })
  deadlineAt!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeName!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeMasked!: string | null;

  @ApiProperty()
  memberId!: string;

  @ApiProperty()
  memberName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  shareKobo!: string | null;

  @ApiProperty()
  paidKobo!: string;

  @ApiProperty()
  remainingKobo!: string;

  @ApiProperty({ enum: MemberStatus })
  status!: MemberStatus;

  @ApiPropertyOptional({ type: String, nullable: true })
  clearanceCode!: string | null;

  @ApiProperty({ type: [PublicMemberTimelineItemDto] })
  timeline!: PublicMemberTimelineItemDto[];
}

export class PublicClearanceDto {
  @ApiProperty()
  code!: string;

  @ApiProperty()
  memberName!: string;

  @ApiProperty({ enum: MemberStatus })
  status!: MemberStatus;

  @ApiProperty()
  flowTitle!: string;

  @ApiProperty()
  flowSlug!: string;

  @ApiProperty()
  currency!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  shareKobo!: string | null;

  @ApiProperty()
  paidKobo!: string;

  @ApiProperty()
  organiserName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeName!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeMasked!: string | null;

  @ApiProperty()
  clearedAt!: string;
}
