import { Module } from '@nestjs/common';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { LedgerModule } from '../ledger/ledger.module';
import { PaymentsModule } from '../payments/payments.module';
import { PayoutsController } from './payouts.controller';
import { PayoutsRecoveryService } from './payouts.recovery';
import { PayoutsService } from './payouts.service';

@Module({
  imports: [PaymentsModule, LedgerModule],
  controllers: [PayoutsController],
  providers: [PayoutsService, PayoutsRecoveryService, FlowRoleGuard],
  exports: [PayoutsService, PayoutsRecoveryService],
})
export class PayoutsModule {}
