import { Injectable, MessageEvent, OnModuleDestroy } from '@nestjs/common';
import { Observable, Subject, filter, interval, map, merge } from 'rxjs';

export type FlowEventType =
  | 'CONTRIBUTION_CONFIRMED'
  | 'CASH_RECORDED'
  | 'FLOW_UPDATED'
  | 'HEARTBEAT';

export interface FlowStreamContributionPayload {
  id: string;
  reference: string;
  receiptCode: string;
  displayName: string;
  amountKobo: string | null;
  isAnonymous: boolean;
  amountHidden: boolean;
  message: string | null;
  source: string;
  paidAt: string;
}

export interface FlowStreamEvent {
  slug: string;
  type: FlowEventType;
  raisedKobo: string;
  cashRecordedKobo: string;
  contribution?: FlowStreamContributionPayload;
  timestamp: string;
}

export interface FlowEventBus {
  emitFlowEvent(event: FlowStreamEvent): void;
  subscribeFlowStream(slug: string, heartbeatMs?: number): Observable<MessageEvent>;
}

/**
 * In-memory RxJS EventBus behind FlowEventBus interface.
 * Can be swapped to Redis Pub/Sub without touching controllers or LedgerService.
 */
@Injectable()
export class EventBusService implements FlowEventBus, OnModuleDestroy {
  private readonly subject = new Subject<FlowStreamEvent>();

  emitFlowEvent(event: FlowStreamEvent): void {
    this.subject.next(event);
  }

  subscribeFlowStream(slug: string, heartbeatMs = 20_000): Observable<MessageEvent> {
    const flowEvents$ = this.subject.asObservable().pipe(
      filter((ev) => ev.slug === slug),
      map(
        (ev): MessageEvent => ({
          type: ev.type,
          data: ev,
        }),
      ),
    );

    const heartbeat$ = interval(heartbeatMs).pipe(
      map(
        (): MessageEvent => ({
          type: 'HEARTBEAT',
          data: {
            type: 'HEARTBEAT',
            slug,
            timestamp: new Date().toISOString(),
          },
        }),
      ),
    );

    return merge(flowEvents$, heartbeat$);
  }

  onModuleDestroy(): void {
    this.subject.complete();
  }
}
