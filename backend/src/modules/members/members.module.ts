import { Module } from '@nestjs/common';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { NotificationsModule } from '../notifications/notifications.module';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';
import { PublicMembersController } from './public-members.controller';

@Module({
  imports: [NotificationsModule],
  controllers: [MembersController, PublicMembersController],
  providers: [MembersService, FlowRoleGuard],
  exports: [MembersService],
})
export class MembersModule {}
