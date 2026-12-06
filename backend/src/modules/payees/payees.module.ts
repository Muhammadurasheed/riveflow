import { Module } from '@nestjs/common';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { PaymentsModule } from '../payments/payments.module';
import { PayeesController } from './payees.controller';
import { PayeesService } from './payees.service';

@Module({
  imports: [PaymentsModule],
  controllers: [PayeesController],
  providers: [PayeesService, FlowRoleGuard],
  exports: [PayeesService],
})
export class PayeesModule {}
