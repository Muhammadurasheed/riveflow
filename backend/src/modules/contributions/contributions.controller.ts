import { Body, Controller, Get, Headers, HttpStatus, MessageEvent, Param, Patch, Post, Res, Sse, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { FlowRole } from '@prisma/client';
import { Response } from 'express';
import { Observable, from, switchMap } from 'rxjs';
import {
  AuthenticatedUser,
  CurrentUser,
  FlowRoles,
} from '../../common/decorators/auth.decorators';
import { Public } from '../../common/decorators/public.decorator';
import { EventBusService } from '../../common/events/event-bus.service';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import {
  RecordCashDto,
  RecordCashResponseDto,
  ReverseCashDto,
  ReverseCashResponseDto,
} from '../ledger/ledger.dto';
import { LedgerService } from '../ledger/ledger.service';
import {
  CreateContributionDto,
  CreateContributionResponseDto,
  CreatePledgeDto,
  PledgeResponseDto,
  PublicContributionStatusDto,
  PublicFlowDto,
  PublicReceiptVerifyDto,
  QuoteContributionDto,
  QuoteContributionResponseDto,
  UpdatePledgeStatusDto,
} from './contributions.dto';
import { ContributionsService } from './contributions.service';

@ApiTags('contributions')
@Controller()
export class ContributionsController {
  constructor(
    private readonly contributions: ContributionsService,
    private readonly ledger: LedgerService,
    private readonly eventBus: EventBusService,
  ) {}

  @Post('public/flows/:slug/quote')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOkResponse({ type: QuoteContributionResponseDto })
  quoteContribution(
    @Param('slug') slug: string,
    @Body() dto: QuoteContributionDto,
  ): Promise<QuoteContributionResponseDto> {
    return this.contributions.quoteForFlow(slug, dto);
  }

  @Post('public/flows/:slug/contributions')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOkResponse({ type: CreateContributionResponseDto })
  createContribution(
    @Param('slug') slug: string,
    @Body() dto: CreateContributionDto,
  ): Promise<CreateContributionResponseDto> {
    return this.contributions.initializePublicContribution(slug, dto);
  }

  @Get('public/contributions/:reference')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOkResponse({ type: PublicContributionStatusDto })
  getPublicStatus(@Param('reference') reference: string): Promise<PublicContributionStatusDto> {
    return this.contributions.getPublicContributionStatus(reference);
  }

  @Get('public/receipts/:code/verify')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOkResponse({ type: PublicReceiptVerifyDto })
  verifyReceipt(@Param('code') code: string): Promise<PublicReceiptVerifyDto> {
    return this.contributions.verifyPublicReceipt(code);
  }

  @Get('public/flows/:slug')
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOkResponse({ type: PublicFlowDto })
  async getPublicFlow(
    @Param('slug') slug: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicFlowDto | undefined> {
    const { dto, etag } = await this.contributions.getPublicFlow(slug);
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');

    if (ifNoneMatch && ifNoneMatch.trim() === etag) {
      res.status(HttpStatus.NOT_MODIFIED);
      return undefined;
    }

    return dto;
  }

  @Sse('public/flows/:slug/stream')
  @Public()
  @SkipThrottle()
  streamPublicFlow(@Param('slug') slug: string): Observable<MessageEvent> {
    return from(this.contributions.assertStreamablePublicFlow(slug)).pipe(
      switchMap(() => this.eventBus.subscribeFlowStream(slug, 20_000)),
    );
  }

  @Post('flows/:id/cash')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: RecordCashResponseDto })
  recordCash(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RecordCashDto,
  ): Promise<RecordCashResponseDto> {
    return this.ledger.recordCashContribution(id, user.id, dto);
  }

  @Post('flows/:id/cash/:contributionId/reverse')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: ReverseCashResponseDto })
  reverseCash(
    @Param('id') id: string,
    @Param('contributionId') contributionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReverseCashDto,
  ): Promise<ReverseCashResponseDto> {
    return this.ledger.reverseCashContribution(id, contributionId, user.id, dto.reason);
  }

  @Post('public/flows/:slug/pledges')
  @Public()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOkResponse({ type: PledgeResponseDto })
  createPublicPledge(
    @Param('slug') slug: string,
    @Body() dto: CreatePledgeDto,
  ): Promise<PledgeResponseDto> {
    return this.contributions.createPublicPledge(slug, dto);
  }

  @Get('flows/:id/pledges')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiOkResponse({ type: [PledgeResponseDto] })
  listFlowPledges(@Param('id') id: string): Promise<PledgeResponseDto[]> {
    return this.contributions.listFlowPledges(id);
  }

  @Patch('flows/:id/pledges/:pledgeId')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: PledgeResponseDto })
  updatePledgeStatus(
    @Param('id') id: string,
    @Param('pledgeId') pledgeId: string,
    @Body() dto: UpdatePledgeStatusDto,
  ): Promise<PledgeResponseDto> {
    return this.contributions.updatePledgeStatus(id, pledgeId, dto);
  }
}
