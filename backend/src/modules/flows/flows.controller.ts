import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FlowRole, FlowStatus } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
  FlowRoles,
} from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import {
  CreateFlowDto,
  FlowResponseDto,
  InviteCollaboratorDto,
  UpdateFlowDto,
} from './flows.dto';
import { FlowsService } from './flows.service';

@ApiTags('flows')
@ApiBearerAuth()
@Controller('flows')
export class FlowsController {
  constructor(private readonly flowsService: FlowsService) {}

  @Post()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOkResponse({ type: FlowResponseDto })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFlowDto,
  ): Promise<FlowResponseDto> {
    return this.flowsService.createDraft(user.id, dto);
  }

  @Get()
  @ApiQuery({ name: 'status', enum: FlowStatus, required: false })
  @ApiOkResponse({ type: [FlowResponseDto] })
  listMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: FlowStatus,
  ): Promise<FlowResponseDto[]> {
    return this.flowsService.listMine(user.id, user.email, status);
  }

  @Get(':id')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiOkResponse({ type: FlowResponseDto })
  getOne(@Param('id') id: string): Promise<FlowResponseDto> {
    return this.flowsService.getById(id);
  }

  @Patch(':id')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: FlowResponseDto })
  update(@Param('id') id: string, @Body() dto: UpdateFlowDto): Promise<FlowResponseDto> {
    return this.flowsService.updateDraftOrActive(id, dto);
  }

  @Delete(':id')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  deleteDraft(@Param('id') id: string): Promise<{ deleted: true }> {
    return this.flowsService.deleteDraft(id);
  }

  @Post(':id/publish')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @ApiOkResponse({ type: FlowResponseDto })
  publish(@Param('id') id: string): Promise<FlowResponseDto> {
    return this.flowsService.publish(id);
  }

  @Post(':id/pause')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @ApiOkResponse({ type: FlowResponseDto })
  pause(@Param('id') id: string): Promise<FlowResponseDto> {
    return this.flowsService.pause(id);
  }

  @Post(':id/resume')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @ApiOkResponse({ type: FlowResponseDto })
  resume(@Param('id') id: string): Promise<FlowResponseDto> {
    return this.flowsService.resume(id);
  }

  @Post(':id/close')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  @ApiOkResponse({ type: FlowResponseDto })
  close(@Param('id') id: string): Promise<FlowResponseDto> {
    return this.flowsService.close(id);
  }

  @Post(':id/duplicate')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: FlowResponseDto })
  duplicate(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FlowResponseDto> {
    return this.flowsService.duplicate(id, user.id);
  }

  @Post(':id/collaborators')
  @UseGuards(FlowRoleGuard)
  @FlowRoles(FlowRole.OWNER)
  inviteCollaborator(@Param('id') id: string, @Body() dto: InviteCollaboratorDto) {
    return this.flowsService.inviteCollaborator(id, dto);
  }
}
