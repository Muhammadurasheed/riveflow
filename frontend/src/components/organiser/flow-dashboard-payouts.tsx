'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  Play,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { AmountInput } from '@/components/ui/amount-input';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import { formatMoneyText, type SupportedCurrency } from '@/lib/money';
import { downloadPayoutStatementPdf } from '@/lib/pdf-generators';

type PayoutDto = components['schemas']['PayoutRequestResponseDto'];

export function FlowDashboardPayouts({
  flowId,
  idToken,
}: {
  flowId: string;
  idToken: string;
}) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [requestOpen, setRequestOpen] = useState(false);
  const [amountMinor, setAmountMinor] = useState('500000');
  const [purpose, setPurpose] = useState('');
  const [simulateCrash, setSimulateCrash] = useState(false);

  const payoutsQuery = useQuery({
    queryKey: ['flow-payouts', flowId, idToken],
    queryFn: async () => {
      const res = await createAuthedClient(idToken).GET('/flows/{id}/payouts', {
        params: { path: { id: flowId } },
      });
      return unwrapApi(res);
    },
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['flow-payouts', flowId] });
    void queryClient.invalidateQueries({ queryKey: ['flow-overview', flowId] });
  };

  const requestMutation = useMutation({
    mutationFn: async () => {
      const res = await createAuthedClient(idToken).POST('/flows/{id}/payouts', {
        params: { path: { id: flowId } },
        body: {
          amountKobo: BigInt(amountMinor || '0').toString(),
          purpose: purpose.trim(),
        },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      invalidate();
      setRequestOpen(false);
      setPurpose('');
      showToast('Payout request created');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const cosignMutation = useMutation({
    mutationFn: async (payoutId: string) => {
      const res = await createAuthedClient(idToken).POST(
        '/flows/{id}/payouts/{payoutId}/cosign',
        { params: { path: { id: flowId, payoutId } } },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      invalidate();
      showToast('Co-signed & approved for disbursement');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const executeMutation = useMutation({
    mutationFn: async (params: { payoutId: string; crash: boolean }) => {
      const res = await createAuthedClient(idToken).POST(
        '/flows/{id}/payouts/{payoutId}/execute',
        {
          params: { path: { id: flowId, payoutId: params.payoutId } },
          body: { simulateCrashAfterTransfer: params.crash },
        },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      invalidate();
      showToast('Payout Saga completed & DEBIT posted');
    },
    onError: (err) => {
      invalidate();
      showToast(extractApiError(err));
    },
  });

  const recoverMutation = useMutation({
    mutationFn: async (payoutId: string) => {
      const res = await createAuthedClient(idToken).POST(
        '/flows/{id}/payouts/{payoutId}/recover',
        { params: { path: { id: flowId, payoutId } } },
      );
      return unwrapApi(res);
    },
    onSuccess: (stats) => {
      invalidate();
      showToast(
        `Recovery scanned ${stats?.scanned ?? 0}: ${stats?.completed ?? 0} completed, ${stats?.compensated ?? 0} compensated`,
      );
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  if (payoutsQuery.isLoading || !payoutsQuery.data) {
    return <FlowCardSkeleton />;
  }

  const data = payoutsQuery.data;
  const currency = (data.currency as SupportedCurrency) || 'NGN';
  const availableMinor = BigInt(data.availableToDisburseKobo || '0');
  const pendingMinor = BigInt(data.pendingSettlementKobo || '0');

  const handleStatementPdf = async (p: PayoutDto) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://riveflow.live';
    const verifyUrl = `${origin}/payouts/${encodeURIComponent(p.id)}/verify`;
    await downloadPayoutStatementPdf({
      payoutId: p.id,
      flowTitle: data.flowTitle,
      purpose: p.purpose,
      amountLabel: formatMoneyText(p.amountKobo, currency),
      payeeLine: data.payee
        ? `${data.payee.resolvedName} (${data.payee.accountMasked})`
        : 'Verified Payee',
      koraRef: p.koraPayoutRef ?? p.idempotencyKey,
      status: p.status,
      paidDate: formatShortDate(p.paidAt ?? p.createdAt),
      verifyUrl,
    });
    showToast('Payout statement PDF downloaded');
  };

  return (
    <div className="space-y-6">
      {/* Settlement-Aware Balance Breakdown */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <StatCard
          label="Total Kora-verified"
          value={<MoneyAmount minor={data.raisedKobo} currency={currency} />}
          sublabel="Confirmed on Flow ledger"
        />
        <StatCard
          label="Pending settlement"
          value={<MoneyAmount minor={pendingMinor} currency={currency} />}
          sublabel="Card payments clear T+1 (24h)"
          className={pendingMinor > 0n ? 'border-sun/35 bg-sun/8' : undefined}
        />
        <StatCard
          label="Available to disburse"
          value={<MoneyAmount minor={availableMinor} currency={currency} />}
          sublabel={`Released so far: ${formatMoneyText(data.releasedKobo, currency)}`}
          className="border-river-500/35 bg-river-100/40"
        />
      </div>

      {/* Payee Verification & Tier Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-1)]">
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill tone="river" label={data.ownerKycTier.replace('_', ' ')} />
          {data.hasCosigner && (
            <StatusPill tone="verified" label="Co-signer required" />
          )}
          {data.ownerKycTier !== 'TIER_2' && (
            <Link
              href="/app/verify"
              className="text-xs font-semibold text-river-700 hover:underline"
            >
              Upgrade to Tier 2 (unlimited payouts)
            </Link>
          )}
        </div>

        <Button
          type="button"
          variant="primary"
          disabled={!data.payee || availableMinor <= 0n || data.ownerKycTier === 'TIER_0'}
          onClick={() => {
            setAmountMinor(availableMinor.toString());
            setRequestOpen(true);
          }}
        >
          <ArrowUpRight className="h-4 w-4" />
          Request Payout
        </Button>
      </div>

      {data.payee ? (
        <PayeeCard
          resolvedName={data.payee.resolvedName}
          bankName={data.payee.bankName ?? data.payee.currency}
          accountMasked={data.payee.accountMasked}
          verified
        />
      ) : (
        <div className="rounded-2xl border border-sun/40 bg-sun/10 p-4 text-sm text-ink-950">
          Resolve a destination payee in Step 5 of{' '}
          <Link href={`/app/new?flowId=${flowId}&step=5`} className="font-semibold text-river-700 underline">
            Flow setup
          </Link>{' '}
          before requesting payouts.
        </div>
      )}

      {/* Payout Requests & Live Saga Tracker */}
      {data.payouts.length === 0 ? (
        <EmptyState
          imageKey="e3EmptyPayouts"
          title="No payouts requested yet"
          description="Only settled funds (Available Now) can be released to your verified destination account."
        />
      ) : (
        <div className="space-y-3.5">
          {data.payouts.map((p) => {
            const canExecute = p.status === 'APPROVED';
            const needsRecover =
              p.status === 'PROCESSING' ||
              p.sagaState === 'INITIATED' ||
              p.sagaState === 'TRANSFER_CONFIRMED';

            return (
              <article
                key={p.id}
                className="space-y-3.5 rounded-[22px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill
                        tone={
                          p.status === 'PAID'
                            ? 'success'
                            : p.status === 'FAILED' || p.status === 'REJECTED'
                              ? 'danger'
                              : p.status === 'PROCESSING'
                                ? 'river'
                                : 'warning'
                        }
                        label={p.status}
                      />
                      {p.sagaState && (
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-ink-600">
                          Saga: {p.sagaState}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-semibold text-ink-950">{p.purpose}</p>
                    <p className="mt-0.5 text-xs text-ink-400 tabular-nums">
                      Ref: {p.koraPayoutRef ?? p.idempotencyKey} · Created{' '}
                      {formatShortDate(p.createdAt)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xl font-bold text-ink-950 tabular-nums">
                      <MoneyAmount minor={p.amountKobo} currency={currency} />
                    </p>
                    {p.paidAt && (
                      <p className="text-xs text-success">
                        Paid {formatShortDate(p.paidAt)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Live Saga Step Progress Strip */}
                <div className="grid grid-cols-4 gap-1.5 text-[11px] font-medium">
                  {[
                    { key: 'REQ', label: '1. Requested', active: true },
                    {
                      key: 'APP',
                      label: '2. Approved',
                      active:
                        p.status === 'APPROVED' ||
                        p.status === 'PROCESSING' ||
                        p.status === 'PAID',
                    },
                    {
                      key: 'XFER',
                      label: '3. Kora Sent',
                      active:
                        p.sagaState === 'TRANSFER_CONFIRMED' ||
                        p.sagaState === 'LEDGER_UPDATED' ||
                        p.sagaState === 'COMPLETED' ||
                        p.status === 'PAID',
                    },
                    {
                      key: 'DONE',
                      label: '4. Ledger Debit',
                      active:
                        p.sagaState === 'COMPLETED' || p.status === 'PAID',
                    },
                  ].map((step) => (
                    <div
                      key={step.key}
                      className={
                        step.active
                          ? 'rounded-lg bg-river-100 px-2.5 py-1.5 text-river-700'
                          : 'rounded-lg bg-surface-2 px-2.5 py-1.5 text-ink-400'
                      }
                    >
                      {step.label}
                    </div>
                  ))}
                </div>

                {p.failureReason && (
                  <p className="flex items-center gap-1.5 rounded-xl bg-danger/10 px-3 py-2 text-xs text-danger">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {p.failureReason}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {p.status === 'AWAITING_COSIGN' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      loading={cosignMutation.isPending}
                      onClick={() => cosignMutation.mutate(p.id)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Co-sign Approve
                    </Button>
                  )}

                  {p.status === 'REQUESTED' && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-ink-600">
                      <Clock className="h-3.5 w-3.5" />
                      Queued for Rive Ops review (`/admin`)
                    </span>
                  )}

                  {canExecute && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        loading={executeMutation.isPending}
                        onClick={() =>
                          executeMutation.mutate({ payoutId: p.id, crash: simulateCrash })
                        }
                      >
                        <Play className="h-3.5 w-3.5" />
                        {simulateCrash ? 'Execute + Simulate Crash' : 'Execute Kora Transfer'}
                      </Button>

                      {data.crashHarnessEnabled && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-sun cursor-pointer">
                          <input
                            type="checkbox"
                            checked={simulateCrash}
                            onChange={(e) => setSimulateCrash(e.target.checked)}
                          />
                          <Zap className="h-3.5 w-3.5" />
                          Dev Crash Harness
                        </label>
                      )}
                    </>
                  )}

                  {needsRecover && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={recoverMutation.isPending}
                      onClick={() => recoverMutation.mutate(p.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Run Saga Recovery
                    </Button>
                  )}

                  {p.status === 'PAID' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleStatementPdf(p)}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Payout Statement PDF
                      </Button>
                      <Link
                        href={`/payouts/${encodeURIComponent(p.id)}/verify`}
                        className="text-xs font-semibold text-river-700 hover:underline"
                      >
                        Public Verify Link
                      </Link>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Request Payout Sheet */}
      <ResponsiveSheet
        open={requestOpen}
        onOpenChange={setRequestOpen}
        title="Request Payout Release"
        description={`Disbursing directly to ${data.payee?.resolvedName ?? 'verified payee'}.`}
        footer={
          <Button
            type="button"
            variant="primary"
            className="w-full"
            disabled={purpose.trim().length < 5 || BigInt(amountMinor || '0') <= 0n}
            loading={requestMutation.isPending}
            onClick={() => requestMutation.mutate()}
          >
            <ShieldCheck className="h-4 w-4" />
            Submit Payout Request
          </Button>
        }
      >
        <div className="space-y-4">
          <AmountInput
            label="Payout amount"
            valueMinor={amountMinor}
            onChangeMinor={setAmountMinor}
            currency={currency}
            hint={`Available now: ${formatMoneyText(availableMinor, currency)}`}
          />

          <Field
            label="Purpose of disbursement"
            required
            hint="Shown publicly on the Flow Transparency Ledger & Payout Statement PDF."
          >
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              maxLength={200}
              placeholder="e.g. Deposit to LUTH Surgical Unit"
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
            />
          </Field>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
