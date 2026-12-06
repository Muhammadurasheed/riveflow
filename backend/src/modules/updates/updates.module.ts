import { Module } from '@nestjs/common';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { NotificationsModule } from '../notifications/notifications.module';
import { UpdatesController } from './updates.controller';
import { UpdatesService } from './updates.service';

@Module({
  imports: [NotificationsModule],
  controllers: [UpdatesController],
  providers: [UpdatesService, FlowRoleGuard],
  exports: [UpdatesService],
})
export class UpdatesModule {}
