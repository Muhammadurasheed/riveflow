import { Module } from '@nestjs/common';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { FlowMediaController } from './flow-media.controller';

@Module({
  controllers: [DocumentsController, FlowMediaController],
  providers: [DocumentsService, FlowRoleGuard],
  exports: [DocumentsService],
})
export class DocumentsModule {}
