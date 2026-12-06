import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Flow,
  FlowCategory,
  FlowRole,
  FlowStatus,
  FlowType,
  Prisma,
} from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateFlowDto,
  FlowResponseDto,
  InviteCollaboratorDto,
  UpdateFlowDto,
} from './flows.dto';
import { generateFlowSlug } from './flows.slug';

function serializeFlow(flow: Flow): FlowResponseDto {
  return {
    id: flow.id,
    slug: flow.slug,
    type: flow.type,
    category: flow.category,
    title: flow.title,
    story: flow.story,
    coverImageUrl: flow.coverImageUrl,
    galleryUrls: flow.galleryUrls,
    currency: flow.currency,
    acceptedPaymentCurrencies: flow.acceptedPaymentCurrencies,
    targetKobo: flow.targetKobo !== null ? flow.targetKobo.toString() : null,
    deadlineAt: flow.deadlineAt ? flow.deadlineAt.toISOString() : null,
    deadlinePolicy: flow.deadlinePolicy,
    status: flow.status,
    overTargetPolicy: flow.overTargetPolicy,
    minContributionKobo: flow.minContributionKobo.toString(),
    suggestedAmounts: flow.suggestedAmounts,
    feePayer: flow.feePayer,
    ledgerVisibility: flow.ledgerVisibility,
    showRoster: flow.showRoster,
    showMessages: flow.showMessages,
    payeeKind: flow.payeeKind,
    hasPasscode: Boolean(flow.passcodeHash),
    raisedKobo: flow.raisedKobo.toString(),
    cashRecordedKobo: flow.cashRecordedKobo.toString(),
    releasedKobo: flow.releasedKobo.toString(),
    settledAvailableKobo: flow.settledAvailableKobo.toString(),
    firstPaymentAt: flow.firstPaymentAt ? flow.firstPaymentAt.toISOString() : null,
    createdAt: flow.createdAt.toISOString(),
    updatedAt: flow.updatedAt.toISOString(),
  };
}

@Injectable()
export class FlowsService {
  constructor(private readonly prisma: PrismaService) {}

  async createDraft(ownerId: string, dto: CreateFlowDto): Promise<FlowResponseDto> {
    const title = dto.title?.trim() || 'Untitled Flow';
    const slug = await this.allocateUniqueSlug(title);
    const category = dto.category ?? FlowCategory.OTHER;

    const flow = await this.prisma.flow.create({
      data: {
        ownerId,
        slug,
        type: dto.type ?? FlowType.POOL,
        category,
        title,
        story: '',
        showRoster: dto.type === FlowType.SPLIT ? false : false,
      },
    });

    return serializeFlow(flow);
  }

  async listMine(userId: string, email: string, status?: FlowStatus): Promise<FlowResponseDto[]> {
    const flows = await this.prisma.flow.findMany({
      where: {
        ...(status ? { status } : {}),
        OR: [
          { ownerId: userId },
          { collaborators: { some: { OR: [{ userId }, { inviteEmail: email }] } } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
    });

    return flows.map(serializeFlow);
  }

  async getById(flowId: string): Promise<FlowResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }
    return serializeFlow(flow);
  }

  async updateDraftOrActive(flowId: string, dto: UpdateFlowDto): Promise<FlowResponseDto> {
    const existing = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!existing) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }
    if (existing.status === FlowStatus.CLOSED) {
      throw new ConflictException({
        code: 'FLOW_CLOSED',
        message: 'Closed Flows cannot be edited.',
      });
    }

    const changedLoggedFields: string[] = [];
    if (
      dto.targetKobo !== undefined &&
      (dto.targetKobo === null ? null : BigInt(dto.targetKobo)) !== existing.targetKobo
    ) {
      changedLoggedFields.push('target amount');
    }
    if (dto.deadlineAt !== undefined) {
      const nextDate = dto.deadlineAt ? new Date(dto.deadlineAt).getTime() : null;
      const prevDate = existing.deadlineAt ? existing.deadlineAt.getTime() : null;
      if (nextDate !== prevDate) changedLoggedFields.push('deadline');
    }
    if (dto.deadlinePolicy !== undefined && dto.deadlinePolicy !== existing.deadlinePolicy) {
      changedLoggedFields.push('deadline rule');
    }
    if (dto.ledgerVisibility !== undefined && dto.ledgerVisibility !== existing.ledgerVisibility) {
      changedLoggedFields.push('privacy visibility');
    }
    if (dto.overTargetPolicy !== undefined && dto.overTargetPolicy !== existing.overTargetPolicy) {
      changedLoggedFields.push('over-target rule');
    }

    const passcodeHash =
      dto.passcode === undefined
        ? undefined
        : dto.passcode === null || dto.passcode.trim() === ''
          ? null
          : createHash('sha256').update(dto.passcode.trim()).digest('hex');

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextFlow = await tx.flow.update({
        where: { id: flowId },
        data: {
          type: dto.type,
          category: dto.category,
          title: dto.title?.trim(),
          story: dto.story,
          coverImageUrl: dto.coverImageUrl,
          galleryUrls: dto.galleryUrls,
          currency: dto.currency,
          acceptedPaymentCurrencies: dto.acceptedPaymentCurrencies,
          targetKobo:
            dto.targetKobo === undefined
              ? undefined
              : dto.targetKobo === null
                ? null
                : BigInt(dto.targetKobo),
          deadlineAt:
            dto.deadlineAt === undefined
              ? undefined
              : dto.deadlineAt === null
                ? null
                : new Date(dto.deadlineAt),
          deadlinePolicy: dto.deadlinePolicy,
          overTargetPolicy: dto.overTargetPolicy,
          minContributionKobo:
            dto.minContributionKobo !== undefined
              ? BigInt(dto.minContributionKobo)
              : undefined,
          suggestedAmounts: dto.suggestedAmounts,
          feePayer: dto.feePayer,
          ledgerVisibility: dto.ledgerVisibility,
          showRoster: dto.showRoster,
          showMessages: dto.showMessages,
          payeeKind: dto.payeeKind,
          passcodeHash,
        },
      });

      if (existing.firstPaymentAt && changedLoggedFields.length > 0) {
        await tx.flowUpdate.create({
          data: {
            flowId,
            isSystem: true,
            body: `Edited after first payment: updated ${changedLoggedFields.join(', ')}.`,
          },
        });
      }

      return nextFlow;
    });

    return serializeFlow(updated);
  }

  async deleteDraft(flowId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!existing) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }
    if (existing.status !== FlowStatus.DRAFT) {
      throw new ConflictException({
        code: 'DELETE_ONLY_DRAFT',
        message: 'Only Draft Flows can be deleted. Active Flows can be paused or closed.',
      });
    }
    await this.prisma.flow.delete({ where: { id: flowId } });
    return { deleted: true };
  }

  async publish(flowId: string): Promise<FlowResponseDto> {
    const flow = await this.prisma.flow.findUnique({
      where: { id: flowId },
      include: { _count: { select: { members: true } } },
    });
    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }
    if (flow.status !== FlowStatus.DRAFT) {
      return serializeFlow(flow);
    }

    if (flow.title.trim().length < 3 || flow.title === 'Untitled Flow') {
      throw new BadRequestException({
        code: 'TITLE_REQUIRED',
        message: 'Give your Flow a clear title before publishing.',
      });
    }
    if (flow.story.trim().length < 10) {
      throw new BadRequestException({
        code: 'STORY_REQUIRED',
        message: 'Add a short story explaining what this Flow is for.',
      });
    }
    if (flow.type === FlowType.SPLIT && flow._count.members === 0) {
      throw new BadRequestException({
        code: 'ROSTER_REQUIRED',
        message: 'Split Flows need at least one member before publishing.',
      });
    }
    if (flow.overTargetPolicy === 'STOP_AT_TARGET' && (!flow.targetKobo || flow.targetKobo <= 0n)) {
      throw new BadRequestException({
        code: 'TARGET_REQUIRED',
        message: 'Set a target amount when using Stop at Target.',
      });
    }

    const updated = await this.prisma.flow.update({
      where: { id: flowId },
      data: { status: FlowStatus.ACTIVE },
    });
    return serializeFlow(updated);
  }

  async pause(flowId: string): Promise<FlowResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    if (flow.status !== FlowStatus.ACTIVE) {
      throw new ConflictException({
        code: 'INVALID_STATE',
        message: 'Only Active Flows can be paused.',
      });
    }
    const updated = await this.prisma.flow.update({
      where: { id: flowId },
      data: { status: FlowStatus.PAUSED },
    });
    return serializeFlow(updated);
  }

  async resume(flowId: string): Promise<FlowResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    if (flow.status !== FlowStatus.PAUSED) {
      throw new ConflictException({
        code: 'INVALID_STATE',
        message: 'Only Paused Flows can be resumed.',
      });
    }
    const updated = await this.prisma.flow.update({
      where: { id: flowId },
      data: { status: FlowStatus.ACTIVE },
    });
    return serializeFlow(updated);
  }

  async close(flowId: string): Promise<FlowResponseDto> {
    const flow = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!flow) throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    if (flow.status === FlowStatus.CLOSED) {
      return serializeFlow(flow);
    }
    const undisbursed = flow.raisedKobo - flow.releasedKobo;
    if (undisbursed > 0n) {
      throw new ConflictException({
        code: 'UNDISBURSED_FUNDS',
        message: 'Pay out remaining funds to your verified payee before closing this Flow.',
      });
    }
    const updated = await this.prisma.flow.update({
      where: { id: flowId },
      data: { status: FlowStatus.CLOSED },
    });
    return serializeFlow(updated);
  }

  async duplicate(flowId: string, ownerId: string): Promise<FlowResponseDto> {
    const source = await this.prisma.flow.findUnique({ where: { id: flowId } });
    if (!source) throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    const title = `${source.title} (Copy)`.slice(0, 70);
    const slug = await this.allocateUniqueSlug(title);

    const copy = await this.prisma.flow.create({
      data: {
        ownerId,
        slug,
        type: source.type,
        category: source.category,
        title,
        story: source.story,
        coverImageUrl: source.coverImageUrl,
        galleryUrls: source.galleryUrls,
        currency: source.currency,
        acceptedPaymentCurrencies: source.acceptedPaymentCurrencies,
        targetKobo: source.targetKobo,
        deadlinePolicy: source.deadlinePolicy,
        overTargetPolicy: source.overTargetPolicy,
        minContributionKobo: source.minContributionKobo,
        suggestedAmounts: source.suggestedAmounts,
        feePayer: source.feePayer,
        ledgerVisibility: source.ledgerVisibility,
        showRoster: source.showRoster,
        showMessages: source.showMessages,
        payeeKind: source.payeeKind,
        status: FlowStatus.DRAFT,
      },
    });
    return serializeFlow(copy);
  }

  async inviteCollaborator(flowId: string, dto: InviteCollaboratorDto) {
    if (dto.role === FlowRole.OWNER) {
      throw new ForbiddenException({
        code: 'INVALID_ROLE',
        message: 'Only Co-organiser or Co-signer roles can be invited.',
      });
    }
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    return this.prisma.flowCollaborator.upsert({
      where: { flowId_inviteEmail: { flowId, inviteEmail: normalizedEmail } },
      create: {
        flowId,
        inviteEmail: normalizedEmail,
        userId: existingUser?.id ?? null,
        role: dto.role,
        acceptedAt: existingUser ? new Date() : null,
      },
      update: {
        role: dto.role,
        userId: existingUser?.id ?? undefined,
      },
    });
  }

  private async allocateUniqueSlug(title: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateFlowSlug(title);
      const exists = await this.prisma.flow.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
    }
    throw new Prisma.PrismaClientKnownRequestError('Failed to allocate unique slug', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });
  }
}
