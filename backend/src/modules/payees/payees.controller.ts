import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FlowRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  FlowRoles,
} from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import {
  InstitutionDirectoryItemDto,
  PayeeResponseDto,
  PayeesService,
  ResolvePayeeDto,
} from './payees.service';

@ApiTags('payees')
@ApiBearerAuth()
@Controller()
export class PayeesController {
  constructor(private readonly payeesService: PayeesService) {}

  @Get('payees/banks')
  @ApiQuery({ name: 'countryCode', required: false, example: 'NG' })
  @ApiOkResponse({ type: [InstitutionDirectoryItemDto] })
  listBanks(@Query('countryCode') countryCode = 'NG'): Promise<InstitutionDirectoryItemDto[]> {
    return this.payeesService.listBanks(countryCode);
  }

  @Get('payees/mobile-money')
  @ApiQuery({ name: 'countryCode', required: false, example: 'GH' })
  @ApiOkResponse({ type: [InstitutionDirectoryItemDto] })
  listMobileMoney(
    @Query('countryCode') countryCode = 'GH',
  ): Promise<InstitutionDirectoryItemDto[]> {
    return this.payeesService.listMobileMoney(countryCode);
  }

  @Get('flows/:id/payee')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiOkResponse({ type: PayeeResponseDto })
  getForFlow(@Param('id') id: string): Promise<PayeeResponseDto | null> {
    return this.payeesService.getForFlow(id);
  }

  @Post('flows/:id/payee/resolve')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({ type: PayeeResponseDto })
  resolveAndSave(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ResolvePayeeDto,
  ): Promise<PayeeResponseDto> {
    return this.payeesService.resolveAndSave(id, user.id, user.role, user.displayName, dto);
  }
}
