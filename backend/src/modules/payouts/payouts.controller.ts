import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FlowRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  FlowRoles,
} from '../../common/decorators/auth.decorators';
import { Public } from '../../common/decorators/public.decorator';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import {
  ExecutePayoutDto,
  FlowPayoutsOverviewDto,
  PayoutRequestResponseDto,
  PublicPayoutVerifyDto,
  RecoveryRunResultDto,
  RequestPayoutDto,
} from './payouts.dto';
import { PayoutsRecoveryService } from './payouts.recovery';
import { PayoutsService } from './payouts.service';

@ApiTags('payouts')
@Controller()
export class PayoutsController {
  constructor(
    private readonly payoutsService: PayoutsService,
    private readonly recoveryService: PayoutsRecoveryService,
  ) {}

  @Get('flows/:id/payouts')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiOkResponse({ type: FlowPayoutsOverviewDto })
  list(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FlowPayoutsOverviewDto> {
    return this.payoutsService.listFlowPayouts(id, user.id);
  }

  @Post('flows/:id/payouts')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @ApiOkResponse({ type: PayoutRequestResponseDto })
  request(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestPayoutDto,
  ): Promise<PayoutRequestResponseDto> {
    return this.payoutsService.requestPayout(id, user.id, dto);
  }

  @Post('flows/:id/payouts/:payoutId/cosign')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.CO_SIGNER, FlowRole.OWNER)
  @ApiOkResponse({ type: PayoutRequestResponseDto })
  cosign(
    @Param('id') id: string,
    @Param('payoutId') payoutId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PayoutRequestResponseDto> {
    return this.payoutsService.cosignPayout(id, payoutId, user.id);
  }

  @Post('flows/:id/payouts/:payoutId/execute')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @ApiOkResponse({ type: PayoutRequestResponseDto })
  execute(
    @Param('id') flowId: string,
    @Param('payoutId') payoutId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ExecutePayoutDto,
  ): Promise<PayoutRequestResponseDto> {
    return this.payoutsService.executePayoutSaga(
      payoutId,
      user.id,
      user.role,
      dto.simulateCrashAfterTransfer ?? false,
      flowId,
      dto.payoutPin,
    );
  }

  @Post('flows/:id/payouts/:payoutId/recover')
  @ApiBearerAuth()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @ApiOkResponse({ type: RecoveryRunResultDto })
  recover(
    @Param('id') id: string,
    @Param('payoutId') payoutId: string,
  ): Promise<RecoveryRunResultDto> {
    return this.recoveryService.recoverPendingPayoutsOnce({ flowId: id, payoutId });
  }

  @Get('public/payouts/:id/verify')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOkResponse({ type: PublicPayoutVerifyDto })
  verifyPublic(@Param('id') id: string): Promise<PublicPayoutVerifyDto> {
    return this.payoutsService.verifyPublicPayout(id);
  }
}
