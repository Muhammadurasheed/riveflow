import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FlowStatus, KycTier, PayoutSagaState, PayoutStatus, ReportStatus } from '@prisma/client';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class AdminApprovePayoutDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  executeNow?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  simulateCrashAfterTransfer?: boolean;
}

export class AdminRejectDto {
  @ApiProperty({ example: 'Missing invoice proof or mismatched payee' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  reason!: string;
}

export class AdminKycDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class AdminResolveReportDto {
  @ApiProperty({ enum: [ReportStatus.ACTIONED, ReportStatus.DISMISSED] })
  @IsIn([ReportStatus.ACTIONED, ReportStatus.DISMISSED])
  status!: ReportStatus;
}

export class AdminPayoutQueueItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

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

  @ApiPropertyOptional({ enum: PayoutSagaState, nullable: true })
  sagaState!: PayoutSagaState | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  koraPayoutRef!: string | null;

  @ApiProperty()
  payeeResolvedName!: string;

  @ApiProperty()
  payeeMasked!: string;

  @ApiProperty()
  nameMatchStatus!: string;

  @ApiProperty()
  requesterEmail!: string;

  @ApiProperty({ enum: KycTier })
  requesterKycTier!: KycTier;

  @ApiProperty()
  createdAt!: string;
}

export class AdminKycQueueItemDto {
  @ApiProperty()
  auditId!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ enum: KycTier })
  currentTier!: KycTier;

  @ApiProperty()
  documentType!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  organisationName!: string | null;

  @ApiProperty()
  submittedAt!: string;
}

export class AdminReportItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  flowSlug!: string;

  @ApiProperty()
  flowTitle!: string;

  @ApiProperty({ enum: FlowStatus })
  flowStatus!: FlowStatus;

  @ApiProperty()
  reason!: string;

  @ApiProperty()
  details!: string;

  @ApiProperty({ enum: ReportStatus })
  status!: ReportStatus;

  @ApiProperty()
  createdAt!: string;
}

export class AdminWebhookItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  provider!: string;

  @ApiProperty()
  eventId!: string;

  @ApiProperty()
  processedAt!: string;
}

export class AdminAuditItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  action!: string;

  @ApiProperty()
  entity!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  entityId!: string | null;

  @ApiProperty()
  createdAt!: string;
}

export class AdminOverviewDto {
  @ApiProperty({ type: [AdminPayoutQueueItemDto] })
  payoutQueue!: AdminPayoutQueueItemDto[];

  @ApiProperty({ type: [AdminKycQueueItemDto] })
  kycQueue!: AdminKycQueueItemDto[];

  @ApiProperty({ type: [AdminReportItemDto] })
  reports!: AdminReportItemDto[];

  @ApiProperty({ type: [AdminWebhookItemDto] })
  webhooks!: AdminWebhookItemDto[];

  @ApiProperty({ type: [AdminAuditItemDto] })
  auditLogs!: AdminAuditItemDto[];

  @ApiProperty()
  crashHarnessEnabled!: boolean;
}
