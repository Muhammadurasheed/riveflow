'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { PublicLayout } from '@/components/layouts/public-layout';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api/client';

export default function ApiStatusPage() {
  const { data, error, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['backend-health'],
    queryFn: async () => {
      const response = await apiClient.GET('/health');
      if (response.data) {
        return response.data;
      }
      const raw = await response.response.clone().json().catch(() => null);
      if (raw && typeof raw === 'object' && 'status' in raw) {
        return raw as { status: 'ok' | 'degraded'; db: string; redis: string; queue: string };
      }
      throw new Error('Could not reach RiveFlow API');
    },
  });

  return (
    <PublicLayout>
      <div className="rounded-[20px] border border-line bg-surface p-6 shadow-[var(--shadow-2)]">
        <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
          System Status · Live Connectivity
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold text-ink-950">
          API & Ledger Infrastructure
        </h1>

        <div className="mt-6 rounded-xl border border-line bg-surface-2 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-ink-950">Backend Health (`GET /health`)</span>
            <Button size="sm" onClick={() => void refetch()} loading={isFetching}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>

          {isLoading ? (
            <p className="mt-4 text-sm text-ink-600">Checking dependencies…</p>
          ) : error ? (
            <div className="mt-4 flex items-center gap-2 text-sm text-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>API unreachable. Ensure backend is running on port 4000.</span>
            </div>
          ) : data ? (
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {(['status', 'db', 'redis', 'queue'] as const).map((key) => {
                const value = data[key];
                const ok = value === 'ok' || value === 'connected';
                return (
                  <div key={key} className="rounded-lg border border-line bg-surface p-3">
                    <dt className="text-xs text-ink-400 uppercase">{key}</dt>
                    <dd
                      className={`mt-1 flex items-center gap-1.5 font-semibold ${
                        ok ? 'text-success' : 'text-sun'
                      }`}
                    >
                      {ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{value}</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          ) : null}
        </div>
      </div>
    </PublicLayout>
  );
}
