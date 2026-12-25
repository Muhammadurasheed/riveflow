import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { FlowRole } from '@prisma/client';
import { FlowRoles } from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import {
  DocumentsService,
  SignedUploadResponseDto,
  SignFlowMediaUploadDto,
} from './documents.service';

@ApiTags('flow-media')
@ApiBearerAuth()
@UseGuards(FlowRoleGuard)
@Controller('flows/:id/media')
export class FlowMediaController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('sign-upload')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOkResponse({ type: SignedUploadResponseDto })
  signUpload(
    @Param('id') id: string,
    @Body() dto: SignFlowMediaUploadDto,
  ): SignedUploadResponseDto {
    return this.documentsService.signMediaUpload(id, dto);
  }
}
