import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { RecoveryRunResultDto } from '../payouts/payouts.dto';
import { PayoutsRecoveryService } from '../payouts/payouts.recovery';
import {
  AdminApprovePayoutDto,
  AdminKycDecisionDto,
  AdminOverviewDto,
  AdminRejectDto,
  AdminResolveReportDto,
} from './admin.dto';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly recoveryService: PayoutsRecoveryService,
  ) {}

  @Get('overview')
  @ApiOkResponse({ type: AdminOverviewDto })
  getOverview(): Promise<AdminOverviewDto> {
    return this.adminService.getOverview();
  }

  @Post('payouts/:payoutId/approve')
  approvePayout(
    @Param('payoutId') payoutId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AdminApprovePayoutDto,
  ) {
    return this.adminService.approvePayout(payoutId, user.id, dto);
  }

  @Post('payouts/:payoutId/reject')
  rejectPayout(
    @Param('payoutId') payoutId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AdminRejectDto,
  ) {
    return this.adminService.rejectPayout(payoutId, user.id, dto.reason);
  }

  @Post('users/:userId/kyc')
  decideKyc(
    @Param('userId') userId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AdminKycDecisionDto,
  ) {
    return this.adminService.decideKyc(userId, user.id, dto);
  }

  @Post('flows/:flowId/freeze')
  freezeFlow(@Param('flowId') flowId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.adminService.setFlowFreeze(flowId, user.id, true);
  }

  @Post('flows/:flowId/unfreeze')
  unfreezeFlow(@Param('flowId') flowId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.adminService.setFlowFreeze(flowId, user.id, false);
  }

  @Post('reports/:reportId/resolve')
  resolveReport(
    @Param('reportId') reportId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AdminResolveReportDto,
  ) {
    return this.adminService.resolveReport(reportId, user.id, dto.status);
  }

  @Post('recovery/run')
  @ApiOkResponse({ type: RecoveryRunResultDto })
  runRecovery(): Promise<RecoveryRunResultDto> {
    return this.recoveryService.recoverPendingPayoutsOnce();
  }
}
