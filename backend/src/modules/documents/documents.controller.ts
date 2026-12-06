import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { FlowRole } from '@prisma/client';
import { FlowRoles } from '../../common/decorators/auth.decorators';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import {
  CreateDocumentDto,
  DocumentsService,
  SignedUploadResponseDto,
  SignUploadDto,
} from './documents.service';

@ApiTags('documents')
@ApiBearerAuth()
@UseGuards(FlowRoleGuard)
@Controller('flows/:id/documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('sign-upload')
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  @ApiOkResponse({ type: SignedUploadResponseDto })
  signUpload(
    @Param('id') id: string,
    @Body() dto: SignUploadDto,
  ): SignedUploadResponseDto {
    return this.documentsService.signUpload(id, dto);
  }

  @Post()
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER)
  create(@Param('id') id: string, @Body() dto: CreateDocumentDto) {
    return this.documentsService.createRecord(id, dto);
  }

  @Get()
  @FlowRoles(FlowRole.OWNER, FlowRole.CO_ORGANISER, FlowRole.CO_SIGNER)
  list(@Param('id') id: string) {
    return this.documentsService.listForFlow(id);
  }
}
