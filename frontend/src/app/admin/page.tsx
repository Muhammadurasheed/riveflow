'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  Play,
  RefreshCw,
  ShieldAlert,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { AdminLayout } from '@/components/layouts/admin-layout';
import { Button } from '@/components/ui/button';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { MoneyAmount } from '@/components/ui/money-amount';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import { formatShortDate } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

export default function AdminRiskConsolePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { firebaseUser, profile, idToken, loading: authLoading } = useAuth();
  const [simulateCrash, setSimulateCrash] = useState(false);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace('/auth?returnTo=/admin');
    }
  }, [authLoading, firebaseUser, router]);

  const overviewQuery = useQuery({
    queryKey: ['admin-overview', idToken],
    enabled: Boolean(idToken && profile?.role === 'ADMIN'),
    queryFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).GET('/admin/overview');
      return unwrapApi(res);
    },
  });

  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ['admin-overview'] });

  const approvePayoutMutation = useMutation({
    mutationFn: async (params: { payoutId: string; executeNow: boolean; crash: boolean }) => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).POST(
        '/admin/payouts/{payoutId}/approve',
        {
          params: { path: { payoutId: params.payoutId } },
          body: {
            executeNow: params.executeNow,
            simulateCrashAfterTransfer: params.crash,
          },
        },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      refresh();
      showToast('Payout action saved');
    },
    onError: (err) => {
      refresh();
      showToast(extractApiError(err));
    },
  });

  const rejectPayoutMutation = useMutation({
    mutationFn: async (params: { payoutId: string; reason: string }) => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).POST(
        '/admin/payouts/{payoutId}/reject',
        {
          params: { path: { payoutId: params.payoutId } },
          body: { reason: params.reason },
        },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      refresh();
      showToast('Payout rejected');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const recoveryMutation = useMutation({
    mutationFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).POST('/admin/recovery/run');
      return unwrapApi(res);
    },
    onSuccess: (stats) => {
      refresh();
      showToast(
        `Recovery scanned ${stats?.scanned ?? 0}: ${stats?.completed ?? 0} completed, ${stats?.compensated ?? 0} compensated`,
      );
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const kycDecisionMutation = useMutation({
    mutationFn: async (params: { userId: string; decision: 'APPROVE' | 'REJECT' }) => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).POST('/admin/users/{userId}/kyc', {
        params: { path: { userId: params.userId } },
        body: { decision: params.decision },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      refresh();
      showToast('KYC decision updated');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const freezeFlowMutation = useMutation({
    mutationFn: async (params: { flowId: string; freeze: boolean }) => {
      if (!idToken) throw new Error('Not signed in');
      const client = createAuthedClient(idToken);
      const res = params.freeze
        ? await client.POST('/admin/flows/{flowId}/freeze', {
            params: { path: { flowId: params.flowId } },
          })
        : await client.POST('/admin/flows/{flowId}/unfreeze', {
            params: { path: { flowId: params.flowId } },
          });
      return unwrapApi(res);
    },
    onSuccess: () => {
      refresh();
      showToast('Flow status updated');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  if (authLoading) {
    return (
      <AdminLayout>
        <FlowCardSkeleton />
      </AdminLayout>
    );
  }

  if (profile && profile.role !== 'ADMIN') {
    return (
      <AdminLayout>
        <div className="mx-auto max-w-md space-y-3 rounded-[24px] border border-line bg-surface p-6 text-center shadow-[var(--shadow-1)]">
          <ShieldAlert className="mx-auto h-8 w-8 text-danger" />
          <h1 className="font-display text-2xl font-semibold text-ink-950">
            Rive Ops Access Required
          </h1>
          <p className="text-sm text-ink-600">
            Your account ({profile.email}) holds standard `USER` role. Grant `ADMIN` role in
            Supabase Postgres for Ops console access.
          </p>
        </div>
      </AdminLayout>
    );
  }

  const overview = overviewQuery.data;

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-ink-950">
              Rive Ops Risk &amp; Recovery Console
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              Review third-party payee risks, KYC Tier 2 IDs, abuse reports, and Saga recovery.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {overview?.crashHarnessEnabled && (
              <label className="inline-flex items-center gap-1.5 rounded-full border border-sun/40 bg-sun/12 px-3 py-1.5 text-xs font-medium text-ink-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateCrash}
                  onChange={(e) => setSimulateCrash(e.target.checked)}
                />
                <Zap className="h-3.5 w-3.5 text-sun" />
                Dev Crash Harness
              </label>
            )}
            <Button
              type="button"
              variant="secondary"
              loading={recoveryMutation.isPending}
              onClick={() => recoveryMutation.mutate()}
            >
              <RefreshCw className="h-4 w-4" />
              Run Saga Recovery Job
            </Button>
          </div>
        </div>

        {/* 1. Payout Risk Queue */}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-950">
            <ShieldAlert className="h-5 w-5 text-river-700" />
            Payout Risk Queue ({overview?.payoutQueue.length ?? 0})
          </h2>

          {!overview ? (
            <FlowCardSkeleton />
          ) : overview.payoutQueue.length === 0 ? (
            <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-600">
              No payouts in queue.
            </p>
          ) : (
            <div className="space-y-3">
              {overview.payoutQueue.map((p) => (
                <article
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-1)]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-950">{p.flowTitle}</span>
                      <StatusPill
                        tone={
                          p.status === 'PAID'
                            ? 'success'
                            : p.status === 'PROCESSING'
                              ? 'river'
                              : 'warning'
                        }
                        label={p.status}
                      />
                      <StatusPill
                        tone={p.nameMatchStatus === 'THIRD_PARTY' ? 'warning' : 'verified'}
                        label={`Payee: ${p.nameMatchStatus}`}
                      />
                    </div>
                    <p className="text-sm text-ink-600">{p.purpose}</p>
                    <p className="text-xs text-ink-400 tabular-nums">
                      To {p.payeeResolvedName} ({p.payeeMasked}) · Requester: {p.requesterEmail} (
                      {p.requesterKycTier})
                      {p.koraPayoutRef ? ` · Ref ${p.koraPayoutRef}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-lg font-bold text-ink-950 tabular-nums">
                      <MoneyAmount
                        minor={p.amountKobo}
                        currency={(p.currency as SupportedCurrency) || 'NGN'}
                      />
                    </span>

                    {(p.status === 'REQUESTED' ||
                      p.status === 'UNDER_REVIEW' ||
                      p.status === 'APPROVED') && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            approvePayoutMutation.mutate({
                              payoutId: p.id,
                              executeNow: false,
                              crash: false,
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            approvePayoutMutation.mutate({
                              payoutId: p.id,
                              executeNow: true,
                              crash: simulateCrash,
                            })
                          }
                        >
                          <Play className="h-3.5 w-3.5" />
                          {simulateCrash ? 'Disburse + Crash' : 'Approve & Disburse'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            rejectPayoutMutation.mutate({
                              payoutId: p.id,
                              reason: 'Rejected by Rive Ops review',
                            })
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* 2. KYC Tier 2 Queue */}
        <section id="users" className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-950">
            <Users className="h-5 w-5 text-river-700" />
            Trust Tiers (Tier 2 Submissions) ({overview?.kycQueue.length ?? 0})
          </h2>

          {overview?.kycQueue.length ? (
            <div className="space-y-2.5">
              {overview.kycQueue.map((k) => (
                <div
                  key={k.auditId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
                >
                  <div>
                    <p className="font-semibold text-ink-950">
                      {k.displayName} ({k.email})
                    </p>
                    <p className="text-xs text-ink-600">
                      Doc: {k.documentType}
                      {k.organisationName ? ` · Org: ${k.organisationName}` : ''} · Submitted{' '}
                      {formatShortDate(k.submittedAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        kycDecisionMutation.mutate({ userId: k.userId, decision: 'APPROVE' })
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve Tier 2
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        kycDecisionMutation.mutate({ userId: k.userId, decision: 'REJECT' })
                      }
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-ink-600">
              No pending Tier 2 applications.
            </p>
          )}
        </section>

        {/* 3. Reports Queue */}
        <section id="reports" className="space-y-3">
          <h2 className="text-lg font-semibold text-ink-950">
            Flow Reports ({overview?.reports.length ?? 0})
          </h2>
          {overview?.reports.length ? (
            <div className="space-y-2.5">
              {overview.reports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
                >
                  <div>
                    <p className="font-semibold text-ink-950">
                      {r.flowTitle} ({r.flowStatus}) — {r.reason}
                    </p>
                    <p className="text-xs text-ink-600">{r.details}</p>
                  </div>
                  <div className="flex gap-2">
                    {r.flowStatus !== 'UNDER_REVIEW' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          freezeFlowMutation.mutate({ flowId: r.flowId, freeze: true })
                        }
                      >
                        Freeze Flow
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          freezeFlowMutation.mutate({ flowId: r.flowId, freeze: false })
                        }
                      >
                        Unfreeze Flow
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-ink-600">
              Zero open abuse reports.
            </p>
          )}
        </section>

        {/* 4. Webhook & Audit Logs */}
        <section id="webhooks" className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3 rounded-[20px] border border-line bg-surface p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-950">
              <Activity className="h-4 w-4 text-river-700" />
              Recent Webhook Events
            </h3>
            <div className="space-y-2 text-xs">
              {(overview?.webhooks ?? []).map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between border-b border-line pb-1.5"
                >
                  <span className="font-medium text-ink-950 tabular-nums">{w.eventId}</span>
                  <span className="text-ink-400">{formatShortDate(w.processedAt)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-[20px] border border-line bg-surface p-5">
            <h3 className="text-sm font-semibold text-ink-950">Recent Audit Log</h3>
            <div className="space-y-2 text-xs">
              {(overview?.auditLogs ?? []).slice(0, 15).map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between border-b border-line pb-1.5"
                >
                  <span className="font-medium text-ink-950">
                    {a.action} · {a.entity}
                  </span>
                  <span className="text-ink-400">{formatShortDate(a.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
