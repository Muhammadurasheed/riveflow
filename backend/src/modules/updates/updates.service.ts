import { Injectable, NotFoundException } from '@nestjs/common';
import { FlowUpdate } from '@prisma/client';
import { EventBusService } from '../../common/events/event-bus.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { escapeHtml, NotificationsService } from '../notifications/notifications.service';
import { CreateFlowUpdateDto, FlowUpdateResponseDto } from './updates.dto';

function serializeUpdate(u: FlowUpdate): FlowUpdateResponseDto {
  const isDeleted = Boolean(u.deletedAt);
  return {
    id: u.id,
    flowId: u.flowId,
    body: isDeleted ? '[Update removed by organiser]' : u.body,
    imageUrls: isDeleted ? [] : u.imageUrls,
    isSystem: u.isSystem,
    isDeleted,
    deletedAt: u.deletedAt ? u.deletedAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  };
}

@Injectable()
export class UpdatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(flowId: string): Promise<FlowUpdateResponseDto[]> {
    const rows = await this.prisma.flowUpdate.findMany({
      where: { flowId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(serializeUpdate);
  }

  async create(
    flowId: string,
    actorId: string,
    dto: CreateFlowUpdateDto,
  ): Promise<FlowUpdateResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const upd = await tx.flowUpdate.create({
        data: {
          flowId,
          body: dto.body.trim(),
          imageUrls: dto.imageUrls ?? [],
          isSystem: false,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'FLOW_UPDATE_POSTED',
          entity: 'FlowUpdate',
          entityId: upd.id,
          after: { flowId },
        },
      });

      return upd;
    });

    this.eventBus.emitFlowEvent({
      slug: flow.slug,
      type: 'FLOW_UPDATED',
      raisedKobo: flow.raisedKobo.toString(),
      cashRecordedKobo: flow.cashRecordedKobo.toString(),
      timestamp: created.createdAt.toISOString(),
    });

    if (dto.notifyContributors) {
      const emails = await this.prisma.contribution.findMany({
        where: { flowId, status: 'SUCCESS', contributorEmail: { not: null } },
        distinct: ['contributorEmail'],
        select: { contributorEmail: true },
        take: 100,
      });

      const appUrl = (process.env.PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
      const flowUrl = `${appUrl}/f/${encodeURIComponent(flow.slug)}`;

      for (const row of emails) {
        if (!row.contributorEmail) continue;
        await this.notifications
          .enqueueTemplateEmail({
            recipientEmail: row.contributorEmail,
            template: 'flow_update_blast',
            subject: `Update on ${flow.title}`,
            html: `<p>New update posted on <strong>${escapeHtml(flow.title)}</strong>:</p><blockquote>${escapeHtml(dto.body.trim())}</blockquote><p><a href="${flowUrl}">View Flow</a></p>`,
            singletonKey: `upd:${created.id}:${row.contributorEmail}`,
          })
          .catch(() => undefined);
      }
    }

    return serializeUpdate(created);
  }

  /**
   * Soft-deletes an update by stamping deletedAt, preserving an immutable public tombstone.
   */
  async removeWithTombstone(
    flowId: string,
    updateId: string,
    actorId: string,
  ): Promise<FlowUpdateResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const existing = await this.prisma.flowUpdate.findFirst({
      where: { id: updateId, flowId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'UPDATE_NOT_FOUND', message: 'Update not found.' });
    }

    if (existing.deletedAt) {
      return serializeUpdate(existing);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.flowUpdate.update({
        where: { id: updateId },
        data: { deletedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'FLOW_UPDATE_TOMBSTONED',
          entity: 'FlowUpdate',
          entityId: updateId,
          before: { body: existing.body },
        },
      });

      return row;
    });

    this.eventBus.emitFlowEvent({
      slug: flow.slug,
      type: 'FLOW_UPDATED',
      raisedKobo: flow.raisedKobo.toString(),
      cashRecordedKobo: flow.cashRecordedKobo.toString(),
      timestamp: new Date().toISOString(),
    });

    return serializeUpdate(updated);
  }
}
