'use client';

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  Lock,
  Radio,
  Receipt,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { PublicLayout } from '@/components/layouts/public-layout';
import { ContributorRow } from '@/components/riveflow/contributor-row';
import { FlowVessel } from '@/components/riveflow/flow-vessel';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { ShareButton } from '@/components/riveflow/share-button';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { MoneyAmount } from '@/components/ui/money-amount';
import { StatusPill } from '@/components/ui/status-pill';
import { useFlowStream, type PublicFlowDto } from '@/hooks/use-flow-stream';
import { formatRelativeTime, formatShortDate, getCategoryCover } from '@/lib/flow-helpers';
import {
  clearPendingContribution,
  readPendingContribution,
  type PendingContributionRecord,
} from '@/lib/kora-client';
import { type SupportedCurrency } from '@/lib/money';
import { ContributeSheet } from './contribute-sheet';
import { PaymentTakeover } from './payment-takeover';
import { PledgeSheet } from './pledge-sheet';
import { ReportSheet } from './report-sheet';

interface PublicFlowViewProps {
  initialFlow: PublicFlowDto;
  initialRefParam?: string;
  initialSourceParam?: string;
  initialMemberToken?: string;
}

export function PublicFlowView({
  initialFlow,
  initialRefParam,
  initialSourceParam,
  initialMemberToken,
}: PublicFlowViewProps) {
  const { flow, mode, refreshFlow } = useFlowStream(initialFlow);
  const [contributeOpen, setContributeOpen] = useState(false);
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [payeeInfoOpen, setPayeeInfoOpen] = useState(false);
  const [payoutsOpen, setPayoutsOpen] = useState(false);
  const [storyExpanded, setStoryExpanded] = useState(false);
  const [activeRef, setActiveRef] = useState<string | null>(initialRefParam ?? null);
  const [pendingRecovery, setPendingRecovery] =
    useState<PendingContributionRecord | null>(null);

  useEffect(() => {
    if (initialRefParam) {
      setActiveRef(initialRefParam);
      return;
    }
    const stored = readPendingContribution(flow.slug);
    if (stored) {
      setPendingRecovery(stored);
    }
  }, [flow.slug, initialRefParam]);

  const currency = (flow.currency as SupportedCurrency) || 'NGN';
  const cover = getCategoryCover(flow.category);
  const targetMinor = flow.targetKobo ? BigInt(flow.targetKobo) : null;
  const raisedMinor = BigInt(flow.raisedKobo || '0');
  const cashMinor = BigInt(flow.cashRecordedKobo || '0');
  const releasedMinor = BigInt(flow.releasedKobo || '0');

  const nowMs = Date.now();
  const deadlineMs = flow.deadlineAt ? new Date(flow.deadlineAt).getTime() : null;
  const isPastDeadline = deadlineMs !== null && deadlineMs < nowMs;
  const isHardStopped =
    flow.deadlinePolicy === 'HARD_STOP' && isPastDeadline;
  const isTargetStopped =
    flow.overTargetPolicy === 'STOP_AT_TARGET' &&
    targetMinor !== null &&
    raisedMinor >= targetMinor;

  const canContribute =
    flow.status === 'ACTIVE' && !isHardStopped && !isTargetStopped;

  const attributionSource = useMemo(() => {
    if (
      initialSourceParam === 'wa' ||
      initialSourceParam === 'qr' ||
      initialSourceParam === 'flyer'
    ) {
      return initialSourceParam;
    }
    return 'link' as const;
  }, [initialSourceParam]);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/f/${flow.slug}?s=link`
      : `https://riveflow.live/f/${flow.slug}`;

  return (
    <PublicLayout
      rightSlot={
        <div className="flex items-center gap-2">
          <span
            className="hidden items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-ink-600 sm:inline-flex"
            title={mode === 'sse' ? 'Live stream connected' : 'Syncing every 8s'}
          >
            <Radio
              className={
                mode === 'sse'
                  ? 'h-3 w-3 text-success'
                  : 'h-3 w-3 text-ink-400'
              }
            />
            {mode === 'sse' ? 'Live' : 'Syncing'}
          </span>
          <ShareButton
            url={shareUrl}
            title={flow.title}
            text={`Support "${flow.title}" on RiveFlow.`}
            label="Share"
          />
        </div>
      }
    >
      <div className="space-y-6 pb-24">
        {/* Reload Recovery Banner if user abandoned mid-checkout earlier */}
        {pendingRecovery && !activeRef && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-river-500/30 bg-river-100/70 px-4 py-3 text-xs text-ink-950">
            <div>
              <p className="font-semibold text-river-700">
                Unfinished payment ({pendingRecovery.reference})
              </p>
              <p className="text-ink-600">
                Completed your transfer? Check confirmation status in one tap.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => setActiveRef(pendingRecovery.reference)}
              >
                Check status
              </Button>
              <button
                type="button"
                onClick={() => {
                  clearPendingContribution(flow.slug);
                  setPendingRecovery(null);
                }}
                className="px-2 py-1 text-xs text-ink-600 hover:text-ink-950 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Flow Lifecycle & Deadline State Banners */}
        {flow.status === 'PAUSED' && (
          <div className="flex items-center gap-3 rounded-2xl border border-sun/40 bg-sun/12 px-4 py-3 text-sm text-ink-950">
            <AlertTriangle className="h-5 w-5 shrink-0 text-sun" />
            <span>
              <strong>Paused by organiser</strong> — new contributions are temporarily off.
            </span>
          </div>
        )}
        {flow.status === 'CLOSED' && (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink-950">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-ink-600" />
            <span>
              <strong>Flow closed</strong> — archived for public transparency. Receipts remain verifiable.
            </span>
          </div>
        )}
        {flow.status === 'UNDER_REVIEW' && (
          <div className="flex items-center gap-3 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>
              <strong>Under review</strong> — pay-ins and payouts are temporarily locked by Rive Ops.
            </span>
          </div>
        )}
        {flow.status === 'ACTIVE' &&
          flow.deadlinePolicy === 'SOFT_REMINDER' &&
          isPastDeadline && (
            <div className="flex items-center gap-3 rounded-2xl border border-sun/40 bg-sun/12 px-4 py-3 text-xs text-ink-950">
              <CalendarClock className="h-4 w-4 shrink-0 text-sun" />
              <span>
                Target date passed ({formatShortDate(flow.deadlineAt)}) —{' '}
                <strong>still open</strong> for late contributions.
              </span>
            </div>
          )}
        {flow.status === 'ACTIVE' && isHardStopped && (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-xs text-ink-950">
            <CalendarClock className="h-4 w-4 shrink-0 text-ink-600" />
            <span>
              Contribution window closed on {formatShortDate(flow.deadlineAt)}.
            </span>
          </div>
        )}

        {/* Cover Hero */}
        <div className="overflow-hidden rounded-[28px] border border-line bg-surface shadow-[var(--shadow-1)]">
          <div className="relative">
            <Image
              src={flow.coverImageUrl || cover.src}
              alt={flow.title}
              width={cover.width}
              height={cover.height}
              priority
              placeholder={flow.coverImageUrl ? 'empty' : 'blur'}
              blurDataURL={cover.blurDataURL}
              sizes="(max-width: 640px) 100vw, 640px"
              className="aspect-video w-full object-cover"
            />
            <div className="absolute top-3 left-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-surface/90 px-3 py-1 text-xs font-semibold text-ink-950 backdrop-blur-sm">
                {flow.category.replace('_', ' ')}
              </span>
              {flow.hasPasscode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-ink-950/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <Lock className="h-3 w-3" />
                  Passcode required
                </span>
              )}
            </div>
          </div>

          <div className="space-y-3 p-5 sm:p-6">
            <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-ink-950 sm:text-4xl">
              {flow.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-600">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-950">
                <ShieldCheck className="h-4 w-4 text-river-700" />
                Organised by {flow.owner.displayName}
              </span>
              {flow.deadlinePolicy !== 'NONE' && flow.deadlineAt && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <CalendarClock className="h-3.5 w-3.5" />
                  Target date: {formatShortDate(flow.deadlineAt)}
                </span>
              )}
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Users className="h-3.5 w-3.5" />
                {flow.contributorCount}{' '}
                {flow.contributorCount === 1 ? 'contribution' : 'contributions'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Flowing Vessel */}
        <FlowVessel
          raisedMinor={raisedMinor}
          targetMinor={targetMinor}
          currency={currency}
          labelSuffix={
            cashMinor > 0n
              ? `+ ${cashMinor > 0n ? 'offline cash tracked separately' : ''}`
              : `Accepts ${flow.acceptedPaymentCurrencies.join(', ')}`
          }
        />

        {/* Verified Payee Trust Card */}
        {flow.payee ? (
          <PayeeCard
            resolvedName={flow.payee.resolvedName}
            bankName={flow.payee.bankName ?? flow.payee.currency}
            accountMasked={flow.payee.accountMasked}
            payeeKind={flow.payeeKind}
            verified
            onExplain={() => setPayeeInfoOpen(true)}
          />
        ) : (
          <div className="rounded-[20px] border border-sun/35 bg-sun/10 p-4 text-xs text-ink-950">
            <StatusPill tone="warning" label="Payee verification pending" />
            <p className="mt-1.5 text-ink-600">
              Funds stay safely inside RiveFlow ledger balances — payouts are blocked until
              the organiser resolves a verified bank account.
            </p>
          </div>
        )}

        {/* Story */}
        <section className="space-y-3 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
          <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            About this Flow
          </h2>
          <p
            className={
              storyExpanded
                ? 'whitespace-pre-line text-sm leading-relaxed text-ink-950'
                : 'line-clamp-6 whitespace-pre-line text-sm leading-relaxed text-ink-950'
            }
          >
            {flow.story}
          </p>
          {flow.story.length > 260 && (
            <button
              type="button"
              onClick={() => setStoryExpanded((v) => !v)}
              className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-river-700 hover:underline cursor-pointer"
            >
              {storyExpanded ? (
                <>
                  Show less <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Read full story <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </section>

        {/* Public Roster Preview (when organiser enabled showRoster) */}
        {flow.showRoster && flow.roster.length > 0 && (
          <section className="space-y-3 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
                Roster ({flow.roster.length})
              </h2>
            </div>
            <div className="divide-y divide-line">
              {flow.roster.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <span className="font-medium text-ink-950">{item.name}</span>
                  <div className="flex items-center gap-2.5">
                    {item.shareKobo && (
                      <span className="text-xs text-ink-600 tabular-nums">
                        <MoneyAmount minor={item.paidKobo} currency={currency} /> /{' '}
                        <MoneyAmount minor={item.shareKobo} currency={currency} />
                      </span>
                    )}
                    <StatusPill
                      tone={
                        item.status === 'CLEARED' || item.status === 'OVERPAID'
                          ? 'success'
                          : item.status === 'PARTIAL'
                            ? 'river'
                            : 'muted'
                      }
                      label={item.status}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent Organiser Updates */}
        {flow.updates.length > 0 && (
          <section className="space-y-3 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
            <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
              Updates
            </h2>
            <div className="space-y-3">
              {flow.updates.map((upd) => (
                <div
                  key={upd.id}
                  className="rounded-xl border border-line bg-surface-2 px-3.5 py-3 text-sm"
                >
                  <p className={upd.isDeleted ? 'italic text-ink-400' : 'text-ink-950'}>
                    {upd.body}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-400">
                    {formatRelativeTime(upd.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Transparency Ledger Summary */}
        <section className="space-y-4 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
              Transparency Ledger
            </h2>
            <button
              type="button"
              onClick={() => setPayoutsOpen(true)}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-river-700 hover:underline cursor-pointer"
            >
              <Receipt className="h-3.5 w-3.5" />
              View payout history ({flow.payouts.length})
            </button>
          </div>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-[11px] text-ink-600">Kora-verified</dt>
              <dd className="mt-1 text-base font-bold text-ink-950 tabular-nums">
                <MoneyAmount minor={raisedMinor} currency={currency} />
              </dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-[11px] text-ink-600">Released to payee</dt>
              <dd className="mt-1 text-base font-bold text-ink-950 tabular-nums">
                <MoneyAmount minor={releasedMinor} currency={currency} />
              </dd>
            </div>
            <div className="col-span-2 rounded-xl bg-surface-2 p-3 sm:col-span-1">
              <dt className="text-[11px] text-ink-600">Offline cash logged</dt>
              <dd className="mt-1 text-base font-bold text-ink-950 tabular-nums">
                <MoneyAmount minor={cashMinor} currency={currency} />
              </dd>
            </div>
          </dl>
        </section>

        {/* Privacy-Filtered Contributor Feed */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            Recent Contributions
          </h2>
          {flow.ledgerVisibility === 'TOTALS_ONLY' ? (
            <div className="rounded-2xl border border-line bg-surface p-4 text-xs text-ink-600">
              This organiser enabled <strong>Totals only</strong> privacy.{' '}
              {flow.contributorCount} confirmed{' '}
              {flow.contributorCount === 1 ? 'payment is' : 'payments are'} reflected in the
              vessel total above.
            </div>
          ) : flow.contributions.length === 0 ? (
            <EmptyState
              imageKey="e2EmptyContributors"
              title="No contributions yet"
              description="Be the first to pour into this vessel — your verified receipt arrives immediately."
            />
          ) : (
            <div className="space-y-2.5">
              {flow.contributions.map((item) => (
                <ContributorRow
                  key={item.id}
                  displayName={item.displayName}
                  anonymous={item.isAnonymous}
                  amountMinor={item.amountHidden ? null : item.amountKobo}
                  currency={currency}
                  timeAgo={formatRelativeTime(item.paidAt)}
                  message={item.message}
                  badge={item.source === 'CASH_RECORDED' ? 'Cash recorded' : undefined}
                />
              ))}
            </div>
          )}
        </section>

        {/* Calm Footer Meta & Secondary Pledge Action */}
        {canContribute && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sun/35 bg-sun/8 px-4 py-3 text-xs">
            <span className="text-ink-950">
              Paying later on payday? Let the organiser plan ahead.
            </span>
            <button
              type="button"
              onClick={() => setPledgeOpen(true)}
              className="min-h-10 font-semibold text-river-700 hover:underline cursor-pointer"
            >
              Make a pledge
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-400">
          <span>Unlisted Flow (`noindex`) · Ref {flow.slug}</span>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-ink-600 hover:text-danger"
          >
            <Flag className="h-3.5 w-3.5" />
            Report concern
          </button>
        </div>
      </div>

      {/* Sticky Contribute CTA Footer */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-[640px] items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-ink-600">Raised so far</p>
            <p className="truncate text-base font-bold text-ink-950 tabular-nums">
              <MoneyAmount minor={raisedMinor} currency={currency} />
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={!canContribute}
            onClick={() => setContributeOpen(true)}
            className="min-w-[168px]"
          >
            {canContribute
              ? 'Contribute now'
              : flow.status === 'PAUSED'
                ? 'Paused'
                : isTargetStopped
                  ? 'Goal reached'
                  : 'Closed'}
          </Button>
        </div>
      </div>

      {/* S17 Contribute Sheet */}
      <ContributeSheet
        open={contributeOpen}
        onOpenChange={setContributeOpen}
        flow={flow}
        memberToken={initialMemberToken}
        attributionSource={attributionSource}
        onStartProcessing={(rec) => {
          setPendingRecovery(null);
          setActiveRef(rec.reference);
        }}
      />

      {/* S22 Pledge Sheet */}
      <PledgeSheet
        open={pledgeOpen}
        onOpenChange={setPledgeOpen}
        flow={flow}
      />

      {/* S23 Report Abuse Sheet */}
      <ReportSheet
        open={reportOpen}
        onOpenChange={setReportOpen}
        flowSlug={flow.slug}
        flowTitle={flow.title}
        onFlowFrozen={refreshFlow}
      />

      {/* S18 Processing & Rising Vessel Celebration Takeover */}
      {activeRef && (
        <PaymentTakeover
          reference={activeRef}
          flow={flow}
          onConfirmed={refreshFlow}
          onDismiss={() => setActiveRef(null)}
        />
      )}

      {/* Payee Verification Explainer Sheet */}
      <ResponsiveSheet
        open={payeeInfoOpen}
        onOpenChange={setPayeeInfoOpen}
        title="Verified Payee Account"
        description="How RiveFlow protects where money settles."
      >
        {flow.payee && (
          <div className="space-y-4 text-sm text-ink-600">
            <div className="rounded-2xl border border-line bg-surface-2 p-4">
              <p className="font-semibold text-ink-950">{flow.payee.resolvedName}</p>
              <p className="mt-1 text-xs tabular-nums">
                {flow.payee.bankName} · {flow.payee.accountMasked} ({flow.payee.currency})
              </p>
              <p className="mt-2 text-xs text-ink-400">
                Verified via Kora NUBAN/MoMo inquiry on {formatShortDate(flow.payee.verifiedAt)}.
              </p>
            </div>
            <p>
              Once a Flow receives its first contribution, the destination payee account cannot
              be silently swapped by the organiser without Rive Ops review.
            </p>
          </div>
        )}
      </ResponsiveSheet>

      {/* Public Payout History Sheet */}
      <ResponsiveSheet
        open={payoutsOpen}
        onOpenChange={setPayoutsOpen}
        title="Released Payout History"
        description={`Disbursements paid to verified recipient (${flow.payee?.resolvedName ?? 'Payee'})`}
      >
        {flow.payouts.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface-2 p-4 text-sm text-ink-600">
            No payouts have been released yet.
          </p>
        ) : (
          <div className="space-y-3">
            {flow.payouts.map((p) => (
              <div
                key={p.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-3.5"
              >
                <div>
                  <p className="text-sm font-semibold text-ink-950">{p.purpose}</p>
                  <p className="mt-0.5 text-xs text-ink-400">
                    Paid {formatShortDate(p.paidAt)}
                  </p>
                </div>
                <span className="text-sm font-bold text-ink-950 tabular-nums">
                  <MoneyAmount minor={p.amountKobo} currency={currency} />
                </span>
              </div>
            ))}
          </div>
        )}
      </ResponsiveSheet>
    </PublicLayout>
  );
}
