'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type PublicFlowDto = components['schemas']['PublicFlowDto'];
export type PublicFeedContributionDto = components['schemas']['PublicFeedContributionDto'];

interface StreamContributionEvent {
  slug: string;
  type: 'CONTRIBUTION_CONFIRMED' | 'CASH_RECORDED' | 'FLOW_UPDATED' | 'HEARTBEAT';
  raisedKobo: string;
  cashRecordedKobo: string;
  contribution?: PublicFeedContributionDto;
}

export function useFlowStream(initialFlow: PublicFlowDto) {
  const [flow, setFlow] = useState<PublicFlowDto>(initialFlow);
  const [mode, setMode] = useState<'sse' | 'polling'>('sse');
  const etagRef = useRef<string | null>(null);

  useEffect(() => {
    setFlow(initialFlow);
  }, [initialFlow]);

  const refreshFlow = useCallback(async () => {
    try {
      const headers: HeadersInit = {};
      if (etagRef.current) {
        headers['If-None-Match'] = etagRef.current;
      }
      const res = await fetch(
        `${API_BASE_URL}/public/flows/${encodeURIComponent(initialFlow.slug)}`,
        { headers, cache: 'no-store' },
      );

      if (res.status === 304) return;
      if (!res.ok) return;

      const nextEtag = res.headers.get('ETag');
      if (nextEtag) etagRef.current = nextEtag;

      const fresh = (await res.json()) as PublicFlowDto;
      setFlow(fresh);
    } catch {
      // ignore transient network errors; next interval retries
    }
  }, [initialFlow.slug]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      setMode('polling');
      return;
    }

    let es: EventSource | null = null;
    let closed = false;

    try {
      es = new EventSource(
        `${API_BASE_URL}/public/flows/${encodeURIComponent(initialFlow.slug)}/stream`,
      );
      setMode('sse');

      const handleIncoming = (event: MessageEvent<string>) => {
        try {
          const payload = JSON.parse(event.data) as StreamContributionEvent;
          if (!payload || payload.type === 'HEARTBEAT') return;

          setFlow((prev) => {
            const existingIds = new Set(prev.contributions.map((c) => c.id));
            const nextContributions =
              payload.contribution && !existingIds.has(payload.contribution.id)
                ? [payload.contribution, ...prev.contributions].slice(0, 50)
                : prev.contributions;

            const isNewContrib =
              payload.contribution && !existingIds.has(payload.contribution.id);

            return {
              ...prev,
              raisedKobo: payload.raisedKobo ?? prev.raisedKobo,
              cashRecordedKobo: payload.cashRecordedKobo ?? prev.cashRecordedKobo,
              contributorCount: isNewContrib
                ? prev.contributorCount + 1
                : prev.contributorCount,
              contributions: nextContributions,
            };
          });
        } catch {
          // ignore malformed event frames
        }
      };

      es.addEventListener('CONTRIBUTION_CONFIRMED', handleIncoming as EventListener);
      es.addEventListener('CASH_RECORDED', handleIncoming as EventListener);
      es.addEventListener('FLOW_UPDATED', () => {
        void refreshFlow();
      });

      es.onerror = () => {
        if (!closed) {
          setMode('polling');
          es?.close();
        }
      };
    } catch {
      setMode('polling');
    }

    return () => {
      closed = true;
      es?.close();
    };
  }, [initialFlow.slug, refreshFlow]);

  // 8-second ETag polling fallback whenever SSE drops or isn't supported.
  useEffect(() => {
    if (mode !== 'polling') return;
    const timer = window.setInterval(() => {
      void refreshFlow();
    }, 8_000);
    return () => window.clearInterval(timer);
  }, [mode, refreshFlow]);

  return { flow, mode, refreshFlow };
}
