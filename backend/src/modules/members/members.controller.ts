import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { FlowRole } from '@prisma/client';
import { FlowRoles } from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import {
  AddMemberDto,
  BulkNudgeItemDto,
  CsvCommitDto,
  MemberResponseDto,
  NudgeMemberResponseDto,
  ParseMemberListDto,
  UpdateMemberDto,
} from './members.dto';
import { MembersService } from './members.service';

@ApiTags('members')
@ApiBearerAuth()
@UseGuards(FlowRoleGuard)
@Controller('flows/:id/members')
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiOkResponse({ type: [MemberResponseDto] })
  list(@Param('id') id: string): Promise<MemberResponseDto[]> {
    return this.membersService.list(id);
  }

  @Get('nudge-list')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: [BulkNudgeItemDto] })
  bulkNudgeList(@Param('id') id: string): Promise<BulkNudgeItemDto[]> {
    return this.membersService.getBulkNudgeList(id);
  }

  @Post(':memberId/nudge')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: NudgeMemberResponseDto })
  nudgeOne(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
  ): Promise<NudgeMemberResponseDto> {
    return this.membersService.nudgeMember(id, memberId);
  }

  @Post('parse-list')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  parseList(@Param('id') id: string, @Body() dto: ParseMemberListDto) {
    return this.membersService.parseList(id, dto);
  }

  @Post('csv-validate')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  validateCsv(@Param('id') id: string, @Body() dto: ParseMemberListDto) {
    return this.membersService.validateCsv(id, dto);
  }

  @Post('csv-commit')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  commitCsv(@Param('id') id: string, @Body() dto: CsvCommitDto) {
    return this.membersService.commitCsv(id, dto.importToken);
  }

  @Post()
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: MemberResponseDto })
  addOne(@Param('id') id: string, @Body() dto: AddMemberDto): Promise<MemberResponseDto> {
    return this.membersService.addOne(id, dto);
  }

  @Patch(':memberId')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: MemberResponseDto })
  updateOne(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberDto,
  ): Promise<MemberResponseDto> {
    return this.membersService.updateOne(id, memberId, dto);
  }

  @Delete(':memberId')
  @FlowRoles(FlowRole.OWNER)
  removeOne(@Param('id') id: string, @Param('memberId') memberId: string) {
    return this.membersService.removeOne(id, memberId);
  }

  @Post(':memberId/rotate-token')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: MemberResponseDto })
  rotateToken(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
  ): Promise<MemberResponseDto> {
    return this.membersService.rotateToken(id, memberId);
  }
}
