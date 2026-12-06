import { Injectable, NotFoundException } from '@nestjs/common';
import { FlowStatus, ReportStatus } from '@prisma/client';
import { createHash } from 'crypto';
import { EventBusService } from '../../common/events/event-bus.service';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateReportDto, CreateReportResponseDto } from './reports.dto';

export const AUTO_FREEZE_REPORT_THRESHOLD = 3;

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async submitPublicReport(
    slug: string,
    dto: CreateReportDto,
    clientIp: string,
  ): Promise<CreateReportResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { slug } });
    if (!flow || flow.status === FlowStatus.DRAFT) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const ipHash = createHash('sha256')
      .update(`${flow.id}:${clientIp || 'unknown'}`)
      .digest('hex');

    const result = await this.prisma.$transaction(async (tx) => {
      const report = await tx.report.create({
        data: {
          flowId: flow.id,
          reason: dto.reason.trim(),
          details: dto.details.trim(),
          reporterContact: dto.reporterContact?.trim() || null,
          reporterIpHash: ipHash,
          status: ReportStatus.OPEN,
        },
      });

      const distinctReporters = await tx.report.findMany({
        where: { flowId: flow.id, status: ReportStatus.OPEN },
        distinct: ['reporterIpHash'],
        select: { reporterIpHash: true },
      });

      const shouldAutoFreeze =
        distinctReporters.length >= AUTO_FREEZE_REPORT_THRESHOLD &&
        flow.status !== FlowStatus.UNDER_REVIEW &&
        flow.status !== FlowStatus.CLOSED;

      let nextStatus = flow.status;
      if (shouldAutoFreeze) {
        nextStatus = FlowStatus.UNDER_REVIEW;
        await tx.flow.update({
          where: { id: flow.id },
          data: { status: FlowStatus.UNDER_REVIEW },
        });
        await tx.auditLog.create({
          data: {
            action: 'FLOW_AUTO_FROZEN_REPORTS',
            entity: 'Flow',
            entityId: flow.id,
            after: {
              distinctReports: distinctReporters.length,
              triggerReportId: report.id,
            },
          },
        });
      }

      return {
        reportId: report.id,
        flowFrozen: shouldAutoFreeze || nextStatus === FlowStatus.UNDER_REVIEW,
        flowStatus: nextStatus,
        distinctCount: distinctReporters.length,
      };
    });

    if (result.flowFrozen) {
      this.logger.warn('flow_auto_frozen_by_reports', {
        flowId: flow.id,
        slug: flow.slug,
        distinctCount: result.distinctCount,
      });
      this.eventBus.emitFlowEvent({
        slug: flow.slug,
        type: 'FLOW_UPDATED',
        raisedKobo: flow.raisedKobo.toString(),
        cashRecordedKobo: flow.cashRecordedKobo.toString(),
        timestamp: new Date().toISOString(),
      });
    }

    return {
      reportId: result.reportId,
      recorded: true,
      flowFrozen: result.flowFrozen,
      flowStatus: result.flowStatus,
    };
  }
}
