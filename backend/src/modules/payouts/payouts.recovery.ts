import { Injectable, OnModuleInit } from '@nestjs/common';
import { PayoutSagaState, PayoutStatus } from '@prisma/client';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueService } from '../../common/queue/queue.service';
import { LedgerService } from '../ledger/ledger.service';
import { PaymentsService } from '../payments/payments.service';
import { RecoveryRunResultDto } from './payouts.dto';

export const QUEUE_RECOVER_PAYOUT_SAGAS = 'recover-payout-sagas';

@Injectable()
export class PayoutsRecoveryService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly payments: PaymentsService,
    private readonly ledger: LedgerService,
    private readonly logger: StructuredLoggerService,
  ) {}

  async onModuleInit(): Promise<void> {
    // Run startup crash recovery without blocking boot if Kora is not configured yet.
    if (this.payments.hasConfiguredCredentials()) {
      void this.recoverPendingPayoutsOnce().catch((err) => {
        this.logger.warn('startup_payout_recovery_error', {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }

    const boss = this.queue.getClient();
    if (!boss) return;

    try {
      await boss.createQueue(QUEUE_RECOVER_PAYOUT_SAGAS);
      await boss.work(QUEUE_RECOVER_PAYOUT_SAGAS, async () => {
        await this.recoverPendingPayoutsOnce();
      });
      await boss.schedule(QUEUE_RECOVER_PAYOUT_SAGAS, '*/5 * * * *');
      this.logger.log('payout_recovery_schedule_registered', { cron: '*/5 * * * *' });
    } catch (err) {
      this.logger.warn('payout_recovery_schedule_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * Scans every non-terminal PayoutRequest (PROCESSING or non-terminal sagaState),
   * queries Kora GET /api/v1/transactions/:reference, and deterministically completes
   * the DEBIT ledger entry or compensates on confirmed failure. Second run is a strict no-op.
   */
  async recoverPendingPayoutsOnce(scope?: {
    flowId?: string;
    payoutId?: string;
  }): Promise<RecoveryRunResultDto> {
    if (!this.payments.hasConfiguredCredentials()) {
      return { scanned: 0, completed: 0, compensated: 0, stillProcessing: 0 };
    }

    const stuck = await this.prisma.payoutRequest.findMany({
      where: {
        ...(scope?.flowId ? { flowId: scope.flowId } : {}),
        ...(scope?.payoutId ? { id: scope.payoutId } : {}),
        OR: [
          { status: PayoutStatus.PROCESSING },
          {
            sagaState: {
              in: [
                PayoutSagaState.INITIATED,
                PayoutSagaState.TRANSFER_CONFIRMED,
                PayoutSagaState.LEDGER_UPDATED,
                PayoutSagaState.COMPENSATING,
              ],
            },
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });

    let completed = 0;
    let compensated = 0;
    let stillProcessing = 0;

    for (const payout of stuck) {
      if (!payout.koraPayoutRef) {
        await this.ledger.compensateFailedPayout({
          payoutId: payout.id,
          reason: 'Recovered stale initiation with no external Kora transfer reference.',
        });
        compensated += 1;
        continue;
      }

      try {
        const verified = await this.payments.verifyPayout(payout.koraPayoutRef);
        if (verified.status === 'success') {
          const res = await this.ledger.applyPayoutDebit({
            payoutId: payout.id,
            koraPayoutRef: payout.koraPayoutRef,
            feeMinor: verified.feeMinor,
            traceId: verified.traceId,
          });
          if (res.applied) completed += 1;
        } else if (verified.status === 'failed') {
          const comp = await this.ledger.compensateFailedPayout({
            payoutId: payout.id,
            reason: verified.message || 'Payout failed during Kora processing.',
          });
          if (comp.compensated) compensated += 1;
        } else {
          stillProcessing += 1;
        }
      } catch (err) {
        this.logger.warn('payout_recovery_verify_error', {
          payoutId: payout.id,
          koraPayoutRef: payout.koraPayoutRef,
          error: err instanceof Error ? err.message : String(err),
        });
        stillProcessing += 1;
      }
    }

    return {
      scanned: stuck.length,
      completed,
      compensated,
      stillProcessing,
    };
  }
}
