'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, LockKeyhole, Plus, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { AppLayout } from '@/components/layouts/app-layout';
import { FlowDashboardPayouts } from '@/components/organiser/flow-dashboard-payouts';
import { PayoutPinSheet } from '@/components/organiser/payout-pin-sheet';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';
import { SelectField } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { StatusPill } from '@/components/ui/status-pill';
import { API_BASE_URL, createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { SupportedCurrency } from '@/lib/money';

export default function OrganiserPayoutsHubPage() {
  const router = useRouter();
  const { firebaseUser, profile, idToken, loading: authLoading } = useAuth();
  const [selectedFlowId, setSelectedFlowId] = useState<string>('');
  const [pinSheetOpen, setPinSheetOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace('/auth?returnTo=/app/payouts');
    }
  }, [authLoading, firebaseUser, router]);

  const flowsQuery = useQuery({
    queryKey: ['my-flows', idToken],
    enabled: Boolean(idToken),
    retry: 2,
    retryDelay: 3500,
    queryFn: async () => {
      if (!idToken) return [];
      const res = await createAuthedClient(idToken).GET('/flows');
      return unwrapApi(res);
    },
  });

  const activeOrEndedFlows = useMemo(
    () => (flowsQuery.data ?? []).filter((f) => f.status !== 'DRAFT'),
    [flowsQuery.data],
  );

  const effectiveFlowId = useMemo(() => {
    if (selectedFlowId && activeOrEndedFlows.some((f) => f.id === selectedFlowId)) {
      return selectedFlowId;
    }
    return activeOrEndedFlows[0]?.id ?? '';
  }, [activeOrEndedFlows, selectedFlowId]);

  const selectedFlow = activeOrEndedFlows.find((f) => f.id === effectiveFlowId) ?? null;

  const totals = useMemo(() => {
    let availableNgn = 0n;
    let releasedNgn = 0n;
    let pendingNgn = 0n;

    for (const f of activeOrEndedFlows) {
      if (f.currency !== 'NGN') continue;
      const raised = BigInt(f.raisedKobo || '0');
      const settled = BigInt(f.settledAvailableKobo || '0');
      const released = BigInt(f.releasedKobo || '0');
      const avail = settled > released ? settled - released : 0n;
      const pend = raised > settled ? raised - settled : 0n;
      availableNgn += avail;
      releasedNgn += released;
      pendingNgn += pend;
    }
    return { availableNgn, releasedNgn, pendingNgn };
  }, [activeOrEndedFlows]);

  if (authLoading || (!firebaseUser && !authLoading)) {
    return (
      <AppLayout>
        <FlowCardSkeleton />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
              Disbursements &amp; Settlements
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-[-0.02em] text-ink-950 sm:text-3xl">
              Payouts
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              Withdraw settled Kora funds directly to each Flow’s verified destination bank or mobile money account.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setPinSheetOpen(true)}
            >
              <LockKeyhole className="h-4 w-4 text-river-700" />
              {profile?.hasPayoutPin ? 'Change Payout PIN' : 'Set Payout PIN'}
            </Button>
            <Link
              href="/app/verify"
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink-950 hover:bg-surface-2"
            >
              <ShieldCheck className="h-4 w-4 text-river-700" />
              <span>Tier: {(profile?.kycTier ?? 'TIER_0').replace('_', ' ')}</span>
            </Link>
            <Link
              href="/app/new"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-river-700 px-4 text-xs font-semibold text-white dark:text-[#071317] shadow-[var(--shadow-1)] hover:opacity-92"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>New Flow</span>
            </Link>
          </div>
        </div>

        {profile && !profile.hasPayoutPin && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-river-500/25 bg-river-100/55 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-river-700" />
              <div>
                <p className="text-sm font-semibold text-ink-950">
                  Set your 4-digit Payout PIN before withdrawing
                </p>
                <p className="text-xs text-ink-600">
                  Add a PIN once and authorise future disbursements smoothly.
                </p>
              </div>
            </div>
            <Button type="button" size="sm" variant="primary" onClick={() => setPinSheetOpen(true)}>
              Create PIN
            </Button>
          </div>
        )}

        {flowsQuery.isError ? (
          <ErrorBoundaryView
            title="Unable to load payout balances"
            message={`${extractApiError(flowsQuery.error)} (API: ${API_BASE_URL})`}
            onRetry={() => void flowsQuery.refetch()}
          />
        ) : flowsQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <FlowCardSkeleton />
            <FlowCardSkeleton />
          </div>
        ) : activeOrEndedFlows.length === 0 ? (
          <EmptyState
            imageKey="e1EmptyFlows"
            title="No published Flows ready for payouts"
            description="Publish a Pool or Split and verify its recipient bank account in Step 5 to unlock payouts."
            actionLabel="Create a Flow"
            onAction={() => router.push('/app/new')}
          />
        ) : (
          <>
            {/* Portfolio Settled Overview */}
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Available to disburse (NGN)"
                value={<MoneyAmount minor={totals.availableNgn} currency="NGN" />}
                sublabel="Settled funds across active NGN Flows"
              />
              <StatCard
                label="Pending settlement (T+1)"
                value={<MoneyAmount minor={totals.pendingNgn} currency="NGN" />}
                sublabel="Clears once card settlement completes"
              />
              <StatCard
                label="Total disbursed (NGN)"
                value={<MoneyAmount minor={totals.releasedNgn} currency="NGN" />}
                sublabel="Completed payouts on immutable ledger"
              />
            </div>

            {/* Flow Switcher Card */}
            <section className="rounded-[22px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="w-full max-w-md">
                  <SelectField
                    label="Select Flow to manage payouts"
                    value={effectiveFlowId}
                    onChange={(e) => setSelectedFlowId(e.target.value)}
                  >
                    {activeOrEndedFlows.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.title} ({f.currency} · {f.status})
                      </option>
                    ))}
                  </SelectField>
                </div>

                {selectedFlow && (
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusPill
                      tone={selectedFlow.status === 'ACTIVE' ? 'success' : 'muted'}
                      label={selectedFlow.currency as SupportedCurrency}
                    />
                    <Link
                      href={`/app/f/${selectedFlow.id}`}
                      className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-river-700 hover:underline"
                    >
                      <span>Open full Flow dashboard</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </Link>
                  </div>
                )}
              </div>
            </section>

            {/* Reused S11 Payouts Management View for selected Flow */}
            {effectiveFlowId && idToken && (
              <FlowDashboardPayouts flowId={effectiveFlowId} idToken={idToken} />
            )}
          </>
        )}
      </div>

      <PayoutPinSheet
        open={pinSheetOpen}
        onOpenChange={setPinSheetOpen}
        hasExistingPin={Boolean(profile?.hasPayoutPin)}
      />
    </AppLayout>
  );
}
