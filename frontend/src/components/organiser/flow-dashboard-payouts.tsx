'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  LockKeyhole,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlock,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PayoutPinSheet } from '@/components/organiser/payout-pin-sheet';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { AmountInput } from '@/components/ui/amount-input';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { PinPadInput } from '@/components/ui/pin-pad-input';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import { formatMoneyText, type SupportedCurrency } from '@/lib/money';
import { downloadPayoutStatementPdf } from '@/lib/pdf-generators';
import { cn } from '@/lib/utils';

type PayoutDto = components['schemas']['PayoutRequestResponseDto'];

function toLocalDateTimeInput(isoOrNull: string | null | undefined): string {
  if (!isoOrNull) return '';
  const d = new Date(isoOrNull);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function addDaysLocalInput(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return toLocalDateTimeInput(d.toISOString());
}

function formatDateTimeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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
  const [pinSheetOpen, setPinSheetOpen] = useState(false);
  const [executeTarget, setExecuteTarget] = useState<{
    payout: PayoutDto;
    crash: boolean;
  } | null>(null);
  const [lockSheetOpen, setLockSheetOpen] = useState(false);

  const [amountMinor, setAmountMinor] = useState('500000');
  const [purpose, setPurpose] = useState('');
  const [requestPin, setRequestPin] = useState('');
  const [releaseMode, setReleaseMode] = useState<'IMMEDIATE' | 'SCHEDULED'>('IMMEDIATE');
  const [scheduledAtLocal, setScheduledAtLocal] = useState('');

  const [executePin, setExecutePin] = useState('');
  const [simulateCrash, setSimulateCrash] = useState(false);
  const [lockInputLocal, setLockInputLocal] = useState('');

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
    void queryClient.invalidateQueries({ queryKey: ['my-flows'] });
  };

  useEffect(() => {
    if (payoutsQuery.data) {
      setLockInputLocal(toLocalDateTimeInput(payoutsQuery.data.payoutLockedUntil));
      void queryClient.invalidateQueries({ queryKey: ['my-flows'] });
    }
  }, [payoutsQuery.data, queryClient]);

  const lockMutation = useMutation({
    mutationFn: async (nextLockedUntilIso: string | null) => {
      const res = await createAuthedClient(idToken).PATCH('/flows/{id}', {
        params: { path: { id: flowId } },
        body: { payoutLockedUntil: nextLockedUntilIso },
      });
      return unwrapApi(res);
    },
    onSuccess: (_data, nextIso) => {
      invalidate();
      setLockSheetOpen(false);
      showToast(
        nextIso
          ? `Payouts locked until ${formatDateTimeLabel(nextIso)}`
          : 'Payout lock removed',
      );
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const requestMutation = useMutation({
    mutationFn: async () => {
      const scheduledIso =
        releaseMode === 'SCHEDULED' && scheduledAtLocal
          ? new Date(scheduledAtLocal).toISOString()
          : undefined;

      const res = await createAuthedClient(idToken).POST('/flows/{id}/payouts', {
        params: { path: { id: flowId } },
        body: {
          amountKobo: BigInt(amountMinor || '0').toString(),
          purpose: purpose.trim(),
          payoutPin: requestPin,
          scheduledFor: scheduledIso,
        },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      invalidate();
      setRequestOpen(false);
      setPurpose('');
      setRequestPin('');
      showToast(
        releaseMode === 'SCHEDULED'
          ? 'Scheduled payout request created'
          : 'Payout request created',
      );
    },
    onError: (err) => {
      const msg = extractApiError(err);
      showToast(msg);
      if (msg.toLowerCase().includes('create a 4-digit payout pin')) {
        setPinSheetOpen(true);
      }
    },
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
      showToast('Co-signed and approved for disbursement');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const executeMutation = useMutation({
    mutationFn: async (params: { payoutId: string; crash: boolean; pin: string }) => {
      const res = await createAuthedClient(idToken).POST(
        '/flows/{id}/payouts/{payoutId}/execute',
        {
          params: { path: { id: flowId, payoutId: params.payoutId } },
          body: {
            simulateCrashAfterTransfer: params.crash,
            payoutPin: params.pin,
          },
        },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      invalidate();
      setExecuteTarget(null);
      setExecutePin('');
      showToast('Payout Saga completed and DEBIT posted');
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
  const lockDateMs = data.payoutLockedUntil ? new Date(data.payoutLockedUntil).getTime() : null;
  const isFlowTimeLocked = lockDateMs !== null && lockDateMs > Date.now();
  const hasFutureDeadline =
    Boolean(data.flowDeadlineAt) && new Date(data.flowDeadlineAt!).getTime() > Date.now();

  const openRequestSheet = () => {
    setAmountMinor(availableMinor.toString());
    setRequestPin('');
    if (isFlowTimeLocked && data.payoutLockedUntil) {
      setReleaseMode('SCHEDULED');
      setScheduledAtLocal(toLocalDateTimeInput(data.payoutLockedUntil));
    } else {
      setReleaseMode('IMMEDIATE');
      setScheduledAtLocal(
        hasFutureDeadline && data.flowDeadlineAt
          ? toLocalDateTimeInput(data.flowDeadlineAt)
          : addDaysLocalInput(7),
      );
    }
    setRequestOpen(true);
  };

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
      {/* Subtle PIN Reminder when organiser has never created one */}
      {!data.hasPayoutPin && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-river-500/25 bg-river-100/55 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-river-700" />
            <div>
              <p className="text-sm font-semibold text-ink-950">
                Create a 4-digit Payout PIN to release funds
              </p>
              <p className="text-xs text-ink-600">
                Quick security step. Every payout request and Kora disbursement is verified with your personal PIN.
              </p>
            </div>
          </div>
          <Button type="button" size="sm" variant="primary" onClick={() => setPinSheetOpen(true)}>
            Create PIN
          </Button>
        </div>
      )}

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
          sublabel="Bank transfers settle instantly; cards clear T+1"
          className={pendingMinor > 0n ? 'border-sun/35 bg-sun/8' : undefined}
        />
        <StatCard
          label="Available to disburse"
          value={<MoneyAmount minor={availableMinor} currency={currency} />}
          sublabel={`Released so far: ${formatMoneyText(data.releasedKobo, currency)}`}
          className="border-river-500/35 bg-river-100/40"
        />
      </div>

      {/* Payee Verification, Security Controls & Payout Lock Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-1)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusPill tone="river" label={data.ownerKycTier.replace('_', ' ')} />
          {data.hasCosigner && <StatusPill tone="verified" label="Co-signer required" />}
          {isFlowTimeLocked && data.payoutLockedUntil && (
            <StatusPill
              tone="warning"
              label={`Locked until ${formatShortDate(data.payoutLockedUntil)}`}
            />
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

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPinSheetOpen(true)}
          >
            <LockKeyhole className="h-4 w-4 text-river-700" />
            {data.hasPayoutPin ? 'Change PIN' : 'Set Payout PIN'}
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setLockInputLocal(
                toLocalDateTimeInput(
                  data.payoutLockedUntil ??
                    (hasFutureDeadline ? data.flowDeadlineAt : null),
                ) || addDaysLocalInput(7),
              );
              setLockSheetOpen(true);
            }}
          >
            {isFlowTimeLocked ? (
              <Lock className="h-4 w-4 text-sun" />
            ) : (
              <CalendarClock className="h-4 w-4 text-river-700" />
            )}
            {isFlowTimeLocked ? 'Edit Payout Lock' : 'Schedule / Lock'}
          </Button>

          <Button
            type="button"
            variant="primary"
            disabled={!data.payee || availableMinor <= 0n || data.ownerKycTier === 'TIER_0'}
            onClick={openRequestSheet}
          >
            <ArrowUpRight className="h-4 w-4" />
            Request Payout
          </Button>
        </div>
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
            const scheduledMs = p.scheduledFor ? new Date(p.scheduledFor).getTime() : null;
            const isItemScheduledFuture = scheduledMs !== null && scheduledMs > Date.now();
            const isReleaseLocked = isFlowTimeLocked || isItemScheduledFuture;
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
                      {p.scheduledFor && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sun/12 px-2.5 py-0.5 text-[11px] font-medium text-ink-950">
                          <CalendarClock className="h-3 w-3 text-sun" />
                          Scheduled {formatShortDate(p.scheduledFor)}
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
                        disabled={isReleaseLocked}
                        onClick={() => {
                          setExecutePin('');
                          setExecuteTarget({ payout: p, crash: simulateCrash });
                        }}
                      >
                        <Play className="h-3.5 w-3.5" />
                        {isReleaseLocked
                          ? `Locked until ${formatShortDate(
                              isItemScheduledFuture ? p.scheduledFor : data.payoutLockedUntil,
                            )}`
                          : simulateCrash
                            ? 'Execute + Simulate Crash'
                            : 'Execute Kora Transfer'}
                      </Button>

                      {data.crashHarnessEnabled && (
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-sun">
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

      {/* Request Payout Sheet (with Schedule / Lock & 4-Digit Obscured PIN) */}
      <ResponsiveSheet
        open={requestOpen}
        onOpenChange={setRequestOpen}
        title="Request Payout Release"
        description={`Disbursing directly to ${data.payee?.resolvedName ?? 'verified payee'}.`}
        snapPoints={[0.75, 0.94]}
        footer={
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={
              !data.hasPayoutPin ||
              purpose.trim().length < 5 ||
              BigInt(amountMinor || '0') <= 0n ||
              !/^\d{4}$/.test(requestPin) ||
              (releaseMode === 'SCHEDULED' && !scheduledAtLocal)
            }
            loading={requestMutation.isPending}
            onClick={() => requestMutation.mutate()}
          >
            <ShieldCheck className="h-4 w-4" />
            {releaseMode === 'SCHEDULED'
              ? 'Authorise & Schedule Payout'
              : 'Authorise & Submit Payout'}
          </Button>
        }
      >
        <div className="space-y-5">
          {!data.hasPayoutPin && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sun/40 bg-sun/12 p-3.5 text-xs text-ink-950">
              <span>You haven&apos;t created a Transaction PIN yet.</span>
              <Button type="button" size="sm" variant="primary" onClick={() => setPinSheetOpen(true)}>
                Create PIN now
              </Button>
            </div>
          )}

          <AmountInput
            label="Payout amount"
            valueMinor={amountMinor}
            onChangeMinor={setAmountMinor}
            currency={currency}
            hint={`Available now: ${formatMoneyText(availableMinor, currency)}${currency === 'NGN' ? ' · Minimum ₦1,000' : ''}`}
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

          {/* Release timing: Immediate vs Scheduled with Flow deadline auto-suggestion */}
          <div className="space-y-2.5 rounded-2xl border border-line bg-surface-2/60 p-3.5">
            <p className="text-xs font-semibold text-ink-600 uppercase">Release timing</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isFlowTimeLocked}
                onClick={() => setReleaseMode('IMMEDIATE')}
                className={cn(
                  'min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                  releaseMode === 'IMMEDIATE'
                    ? 'border-river-700 bg-surface text-river-700 shadow-[var(--shadow-1)]'
                    : 'border-transparent bg-transparent text-ink-600 hover:bg-surface',
                )}
              >
                Immediate release
              </button>
              <button
                type="button"
                onClick={() => setReleaseMode('SCHEDULED')}
                className={cn(
                  'min-h-11 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors cursor-pointer',
                  releaseMode === 'SCHEDULED'
                    ? 'border-river-700 bg-surface text-river-700 shadow-[var(--shadow-1)]'
                    : 'border-transparent bg-transparent text-ink-600 hover:bg-surface',
                )}
              >
                Schedule release date
              </button>
            </div>

            {releaseMode === 'SCHEDULED' && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {hasFutureDeadline && data.flowDeadlineAt && (
                    <button
                      type="button"
                      onClick={() => setScheduledAtLocal(toLocalDateTimeInput(data.flowDeadlineAt))}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-river-700 bg-river-100 px-3 py-1 text-[11px] font-semibold text-river-700"
                    >
                      <Sparkles className="h-3 w-3" />
                      Flow deadline ({formatShortDate(data.flowDeadlineAt)})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setScheduledAtLocal(addDaysLocalInput(7))}
                    className="cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-ink-600 hover:border-river-500"
                  >
                    +7 days
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduledAtLocal(addDaysLocalInput(30))}
                    className="cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-ink-600 hover:border-river-500"
                  >
                    +30 days
                  </button>
                </div>

                <Field label="Release date & time">
                  <input
                    type="datetime-local"
                    value={scheduledAtLocal}
                    min={toLocalDateTimeInput(
                      isFlowTimeLocked && data.payoutLockedUntil
                        ? data.payoutLockedUntil
                        : new Date().toISOString(),
                    )}
                    onChange={(e) => setScheduledAtLocal(e.target.value)}
                    className="min-h-11 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
                  />
                </Field>
              </div>
            )}
          </div>

          <PinPadInput
            id="request-payout-pin"
            label="Transaction PIN"
            value={requestPin}
            onChange={setRequestPin}
            disabled={!data.hasPayoutPin}
            hint="Enter your 4-digit Payout PIN to authorise this release."
          />
        </div>
      </ResponsiveSheet>

      {/* Flow Payout Lock / Schedule Sheet */}
      <ResponsiveSheet
        open={lockSheetOpen}
        onOpenChange={setLockSheetOpen}
        title="Schedule & Lock Flow Payouts"
        description="Prevent early withdrawals until your group goal date or chosen release schedule."
        snapPoints={[0.6, 0.85]}
        footer={
          <div className="flex flex-col gap-2 sm:flex-row">
            {data.payoutLockedUntil && (
              <Button
                type="button"
                variant="secondary"
                className="flex-1"
                loading={lockMutation.isPending}
                onClick={() => lockMutation.mutate(null)}
              >
                <Unlock className="h-4 w-4" />
                Unlock Now
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              className="flex-1"
              disabled={!lockInputLocal}
              loading={lockMutation.isPending}
              onClick={() => lockMutation.mutate(new Date(lockInputLocal).toISOString())}
            >
              <Lock className="h-4 w-4" />
              Save Payout Lock
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-600 uppercase">Suggested lock dates</p>
            <div className="flex flex-wrap gap-2">
              {hasFutureDeadline && data.flowDeadlineAt && (
                <button
                  type="button"
                  onClick={() => setLockInputLocal(toLocalDateTimeInput(data.flowDeadlineAt))}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-river-700 bg-river-100 px-3.5 text-xs font-semibold text-river-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Flow deadline ({formatShortDate(data.flowDeadlineAt)})
                </button>
              )}
              <button
                type="button"
                onClick={() => setLockInputLocal(addDaysLocalInput(7))}
                className="min-h-10 cursor-pointer rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink-950 hover:bg-surface-2"
              >
                Lock 7 days
              </button>
              <button
                type="button"
                onClick={() => setLockInputLocal(addDaysLocalInput(14))}
                className="min-h-10 cursor-pointer rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink-950 hover:bg-surface-2"
              >
                Lock 14 days
              </button>
              <button
                type="button"
                onClick={() => setLockInputLocal(addDaysLocalInput(30))}
                className="min-h-10 cursor-pointer rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink-950 hover:bg-surface-2"
              >
                Lock 30 days
              </button>
            </div>
          </div>

          <Field
            label="Lock payouts until"
            hint="While locked, disbursements cannot execute early, building extra trust with contributors."
          >
            <input
              type="datetime-local"
              value={lockInputLocal}
              min={toLocalDateTimeInput(new Date().toISOString())}
              onChange={(e) => setLockInputLocal(e.target.value)}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
            />
          </Field>
        </div>
      </ResponsiveSheet>

      {/* Organiser Kora Execution PIN Confirmation Sheet */}
      <ResponsiveSheet
        open={Boolean(executeTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setExecuteTarget(null);
            setExecutePin('');
          }
        }}
        title="Confirm Kora Disbursement"
        description={
          executeTarget
            ? `Sending ${formatMoneyText(executeTarget.payout.amountKobo, currency)} to ${data.payee?.resolvedName ?? 'verified payee'}.`
            : undefined
        }
        snapPoints={[0.55, 0.8]}
        footer={
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={!/^\d{4}$/.test(executePin) || executeMutation.isPending}
            loading={executeMutation.isPending}
            onClick={() => {
              if (!executeTarget) return;
              executeMutation.mutate({
                payoutId: executeTarget.payout.id,
                crash: executeTarget.crash,
                pin: executePin,
              });
            }}
          >
            <Play className="h-4 w-4" />
            Authorise Kora Transfer
          </Button>
        }
      >
        <div className="space-y-4">
          <PinPadInput
            id="execute-payout-pin"
            label="Enter your 4-digit Payout PIN"
            value={executePin}
            onChange={setExecutePin}
            autoFocus
            hint="Funds are sent directly via Kora Payouts API and recorded on the public ledger."
          />
        </div>
      </ResponsiveSheet>

      {/* Setup / Change Payout PIN Sheet */}
      <PayoutPinSheet
        open={pinSheetOpen}
        onOpenChange={setPinSheetOpen}
        hasExistingPin={data.hasPayoutPin}
      />
    </div>
  );
}
