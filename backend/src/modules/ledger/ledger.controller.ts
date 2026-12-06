import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { FlowRole } from '@prisma/client';
import { FlowRoles } from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { LedgerEntryResponseDto } from './ledger.dto';
import { LedgerService } from './ledger.service';

@ApiTags('ledger')
@ApiBearerAuth()
@Controller('flows/:id/ledger')
export class LedgerController {
  constructor(private readonly ledgerService: LedgerService) {}

  @Get()
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiOkResponse({ type: [LedgerEntryResponseDto] })
  listEntries(
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ): Promise<LedgerEntryResponseDto[]> {
    const parsed = limit ? Number(limit) : 50;
    return this.ledgerService.listEntries(id, Number.isFinite(parsed) ? parsed : 50);
  }
}
