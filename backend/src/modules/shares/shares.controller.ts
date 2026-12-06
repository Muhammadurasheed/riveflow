import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { FlowRole } from '@prisma/client';
import { FlowRoles } from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { ShareKitDto } from './shares.dto';
import { SharesService } from './shares.service';

@ApiTags('shares')
@ApiBearerAuth()
@UseGuards(FlowRoleGuard)
@Controller('flows/:id/share-kit')
export class SharesController {
  constructor(private readonly sharesService: SharesService) {}

  @Get()
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  @ApiOkResponse({ type: ShareKitDto })
  getShareKit(@Param('id') id: string): Promise<ShareKitDto> {
    return this.sharesService.getShareKit(id);
  }
}
