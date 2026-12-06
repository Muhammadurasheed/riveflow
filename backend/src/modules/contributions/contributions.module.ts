import { Module } from '@nestjs/common';
import { FlowRoleGuard } from '../../common/guards/flow-role.guard';
import { LedgerModule } from '../ledger/ledger.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsModule } from '../payments/payments.module';
import { ContributionsController } from './contributions.controller';
import { ContributionsReconcilerService } from './contributions.reconciler';
import { ContributionsService } from './contributions.service';

@Module({
  imports: [PaymentsModule, LedgerModule, NotificationsModule],
  controllers: [ContributionsController],
  providers: [ContributionsService, ContributionsReconcilerService, FlowRoleGuard],
  exports: [ContributionsService, ContributionsReconcilerService],
})
export class ContributionsModule {}
