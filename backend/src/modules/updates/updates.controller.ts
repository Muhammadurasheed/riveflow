import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { FlowRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  FlowRoles,
} from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { CreateFlowUpdateDto, FlowUpdateResponseDto } from './updates.dto';
import { UpdatesService } from './updates.service';

@ApiTags('updates')
@ApiBearerAuth()
@UseGuards(FlowRoleGuard)
@Controller('flows/:id/updates')
export class UpdatesController {
  constructor(private readonly updatesService: UpdatesService) {}

  @Get()
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiOkResponse({ type: [FlowUpdateResponseDto] })
  list(@Param('id') id: string): Promise<FlowUpdateResponseDto[]> {
    return this.updatesService.list(id);
  }

  @Post()
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: FlowUpdateResponseDto })
  create(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFlowUpdateDto,
  ): Promise<FlowUpdateResponseDto> {
    return this.updatesService.create(id, user.id, dto);
  }

  @Delete(':updateId')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: FlowUpdateResponseDto })
  remove(
    @Param('id') id: string,
    @Param('updateId') updateId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FlowUpdateResponseDto> {
    return this.updatesService.removeWithTombstone(id, updateId, user.id);
  }
}
