import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { FlowStatus, KycTier, PayoutStatus, ReportStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { isDemoCrashHarnessEnabled, PayoutsService } from '../payouts/payouts.service';
import {
  AdminApprovePayoutDto,
  AdminKycDecisionDto,
  AdminOverviewDto,
} from './admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payouts: PayoutsService,
  ) {}

  async getOverview(): Promise<AdminOverviewDto> {
    const [payouts, kycLogs, reports, webhooks, auditLogs] = await Promise.all([
      this.prisma.payoutRequest.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
        include: {
          flow: { select: { title: true, currency: true } },
          payee: { select: { resolvedName: true, accountMasked: true, nameMatchStatus: true } },
          requestedBy: { select: { email: true, kycTier: true } },
        },
      }),
      this.prisma.auditLog.findMany({
        where: { action: 'KYC_TIER2_SUBMITTED', entity: 'User' },
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: { actor: { select: { email: true, displayName: true, kycTier: true } } },
      }),
      this.prisma.report.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { flow: { select: { slug: true, title: true, status: true } } },
      }),
      this.prisma.webhookEvent.findMany({
        orderBy: { processedAt: 'desc' },
        take: 25,
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);

    return {
      payoutQueue: payouts.map((p) => ({
        id: p.id,
        flowId: p.flowId,
        flowTitle: p.flow.title,
        currency: p.flow.currency,
        amountKobo: p.amountKobo.toString(),
        purpose: p.purpose,
        status: p.status,
        sagaState: p.sagaState,
        koraPayoutRef: p.koraPayoutRef,
        payeeResolvedName: p.payee.resolvedName,
        payeeMasked: p.payee.accountMasked,
        nameMatchStatus: p.payee.nameMatchStatus,
        requesterEmail: p.requestedBy.email,
        requesterKycTier: p.requestedBy.kycTier,
        createdAt: p.createdAt.toISOString(),
      })),
      kycQueue: kycLogs
        .filter((log) => log.actor && log.actor.kycTier !== KycTier.TIER_2)
        .map((log) => {
          const meta = (log.after ?? {}) as Record<string, unknown>;
          return {
            auditId: log.id,
            userId: log.entityId ?? '',
            email: log.actor?.email ?? '',
            displayName: log.actor?.displayName ?? '',
            currentTier: log.actor?.kycTier ?? KycTier.TIER_1,
            documentType: String(meta.documentType ?? 'ID'),
            organisationName:
              typeof meta.organisationName === 'string' ? meta.organisationName : null,
            submittedAt: log.createdAt.toISOString(),
          };
        }),
      reports: reports.map((r) => ({
        id: r.id,
        flowId: r.flowId,
        flowSlug: r.flow.slug,
        flowTitle: r.flow.title,
        flowStatus: r.flow.status,
        reason: r.reason,
        details: r.details,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      })),
      webhooks: webhooks.map((w) => ({
        id: w.id,
        provider: w.provider,
        eventId: w.eventId,
        processedAt: w.processedAt.toISOString(),
      })),
      auditLogs: auditLogs.map((a) => ({
        id: a.id,
        action: a.action,
        entity: a.entity,
        entityId: a.entityId,
        createdAt: a.createdAt.toISOString(),
      })),
      crashHarnessEnabled: isDemoCrashHarnessEnabled(),
    };
  }

  async approvePayout(
    payoutId: string,
    adminId: string,
    dto: AdminApprovePayoutDto,
  ) {
    const payout = await this.prisma.payoutRequest.findUnique({ where: { id: payoutId } });
    if (!payout) {
      throw new NotFoundException({ code: 'PAYOUT_NOT_FOUND', message: 'Payout request not found.' });
    }
    if (
      payout.status !== PayoutStatus.REQUESTED &&
      payout.status !== PayoutStatus.UNDER_REVIEW &&
      payout.status !== PayoutStatus.APPROVED
    ) {
      throw new ConflictException({
        code: 'INVALID_PAYOUT_STATE',
        message: 'Payout cannot be approved from its current status.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payoutRequest.update({
        where: { id: payoutId },
        data: { status: PayoutStatus.APPROVED, approvedById: adminId },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'PAYOUT_ADMIN_APPROVED',
          entity: 'PayoutRequest',
          entityId: payoutId,
        },
      });
    });

    if (dto.executeNow) {
      return this.payouts.executePayoutSaga(
        payoutId,
        adminId,
        UserRole.ADMIN,
        dto.simulateCrashAfterTransfer ?? false,
      );
    }

    return { approved: true };
  }

  async rejectPayout(payoutId: string, adminId: string, reason: string) {
    const payout = await this.prisma.payoutRequest.findUnique({ where: { id: payoutId } });
    if (!payout) {
      throw new NotFoundException({ code: 'PAYOUT_NOT_FOUND', message: 'Payout request not found.' });
    }
    if (payout.status === PayoutStatus.PAID || payout.status === PayoutStatus.PROCESSING) {
      throw new ConflictException({
        code: 'PAYOUT_ALREADY_PROCESSING',
        message: 'Paid or processing payouts cannot be rejected.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payoutRequest.update({
        where: { id: payoutId },
        data: { status: PayoutStatus.REJECTED, failureReason: reason.trim() },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'PAYOUT_ADMIN_REJECTED',
          entity: 'PayoutRequest',
          entityId: payoutId,
          after: { reason: reason.trim() },
        },
      });
    });

    return { rejected: true };
  }

  async decideKyc(userId: string, adminId: string, dto: AdminKycDecisionDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found.' });
    }

    await this.prisma.$transaction(async (tx) => {
      if (dto.decision === 'APPROVE') {
        await tx.user.update({
          where: { id: userId },
          data: { kycTier: KycTier.TIER_2 },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: dto.decision === 'APPROVE' ? 'KYC_TIER2_APPROVED' : 'KYC_TIER2_REJECTED',
          entity: 'User',
          entityId: userId,
          after: { note: dto.note ?? null },
        },
      });
    });

    return { updated: true, kycTier: dto.decision === 'APPROVE' ? KycTier.TIER_2 : user.kycTier };
  }

  async setFlowFreeze(flowId: string, adminId: string, freeze: boolean) {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }
    const nextStatus = freeze ? FlowStatus.UNDER_REVIEW : FlowStatus.ACTIVE;

    await this.prisma.$transaction(async (tx) => {
      await tx.flow.update({
        where: { id: flowId },
        data: { status: nextStatus },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: freeze ? 'ADMIN_FLOW_FROZEN' : 'ADMIN_FLOW_UNFROZEN',
          entity: 'Flow',
          entityId: flowId,
        },
      });
    });

    return { status: nextStatus };
  }

  async resolveReport(reportId: string, adminId: string, status: ReportStatus) {
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new NotFoundException({ code: 'REPORT_NOT_FOUND', message: 'Report not found.' });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.report.update({
        where: { id: reportId },
        data: { status },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'ADMIN_REPORT_RESOLVED',
          entity: 'Report',
          entityId: reportId,
          after: { status },
        },
      });
    });

    return { status };
  }
}
