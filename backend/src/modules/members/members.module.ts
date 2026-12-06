import { Module } from '@nestjs/common';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';

@Module({
  controllers: [MembersController],
  providers: [MembersService, FlowRoleGuard],
  exports: [MembersService],
})
export class MembersModule {}
