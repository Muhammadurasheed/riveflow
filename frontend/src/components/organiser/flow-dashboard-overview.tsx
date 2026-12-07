'use client';

import {
  Banknote,
  BarChart3,
  Bell,
  Copy,
  ExternalLink,
  Radio,
} from 'lucide-react';
import Link from 'next/link';
import { ContributorRow } from '@/components/riveflow/contributor-row';
import { FlowVessel } from '@/components/riveflow/flow-vessel';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { Button } from '@/components/ui/button';
import { MoneyAmount } from '@/components/ui/money-amount';
import { StatCard } from '@/components/ui/stat-card';
import { useToast } from '@/components/ui/toast';
import type { components } from '@/lib/api/schema';
import { formatRelativeTime } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

type FlowOverviewDto = components['schemas']['FlowOverviewDto'];
type OrganiserContributionItemDto =
  components['schemas']['OrganiserContributionItemDto'];

const ATTRIBUTION_LABELS: Record<string, string> = {
  wa: 'WhatsApp',
  qr: 'QR Scan',
  flyer: 'Flyer',
  link: 'Direct Link',
};

interface FlowDashboardOverviewProps {
  overview: FlowOverviewDto;
  recentContributions: OrganiserContributionItemDto[];
  sseLive: boolean;
  onOpenRecordCash: () => void;
  onOpenNudges: () => void;
}

export function FlowDashboardOverview({
  overview,
  recentContributions,
  sseLive,
  onOpenRecordCash,
  onOpenNudges,
}: FlowDashboardOverviewProps) {
  const { showToast } = useToast();
  const { flow, payee } = overview;
  const currency = (flow.currency as SupportedCurrency) || 'NGN';
  const targetMinor = flow.targetKobo ? BigInt(flow.targetKobo) : null;

  const maxAttrTotal = overview.attribution.reduce((max, item) => {
    const val = BigInt(item.totalKobo || '0');
    return val > max ? val : max;
  }, 0n);

  const copyLink = async (source: 'link' | 'wa') => {
    const url = `${window.location.origin}/f/${flow.slug}?s=${source}`;
    await navigator.clipboard.writeText(url);
    showToast(source === 'wa' ? 'WhatsApp link copied' : 'Public link copied');
  };

  return (
    <div className="space-y-6">
      {/* Live Stream & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-1)]">
        <div className="flex items-center gap-2 text-xs font-medium text-ink-600">
          <Radio
            className={sseLive ? 'h-4 w-4 text-success' : 'h-4 w-4 text-ink-400'}
          />
          <span>
            {sseLive
              ? 'Live updates connected, listening for incoming payments'
              : 'Periodic sync active'}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => void copyLink('link')}>
            <Copy className="h-4 w-4" />
            Copy Link
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenRecordCash}>
            <Banknote className="h-4 w-4" />
            Record Cash
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onOpenNudges}>
            <Bell className="h-4 w-4" />
            Nudge Pending
          </Button>
          {flow.status !== 'DRAFT' && (
            <>
              <Link
                href={`/app/f/${flow.id}/share`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink-950 hover:bg-surface-2"
              >
                Share Hub &amp; Flyers
              </Link>
              <Link
                href={`/f/${flow.slug}`}
                target="_blank"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-river-700 px-4 text-xs font-semibold text-white dark:text-[#071317]"
              >
                Public Page
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Main Grid: Vessel + Key Figures */}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="flex flex-col items-center justify-center rounded-[24px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
          <FlowVessel
            raisedMinor={flow.raisedKobo}
            targetMinor={targetMinor}
            currency={currency}
            labelSuffix={`${overview.confirmedCount} confirmed`}
          />
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <StatCard
              label="Kora-verified"
              value={<MoneyAmount minor={flow.raisedKobo} currency={currency} />}
              sublabel={`${overview.confirmedCount} total payments`}
            />
            <StatCard
              label="Available to disburse"
              value={
                <MoneyAmount minor={overview.availableToDisburseKobo} currency={currency} />
              }
              sublabel={
                BigInt(overview.pendingSettlementKobo || '0') > 0n
                  ? 'Card payments settle T+1'
                  : 'Settled in Kora balance'
              }
            />
            <StatCard
              label="Offline cash logged"
              value={<MoneyAmount minor={flow.cashRecordedKobo} currency={currency} />}
              sublabel={`${overview.cashCount} manual cash entries`}
            />
            <StatCard
              label="Open pledges"
              value={<MoneyAmount minor={overview.pledgedTotalKobo} currency={currency} />}
              sublabel={`${overview.pledgedCount} awaiting payment`}
              className="border-sun/35 bg-sun/8"
            />
          </div>

          {payee ? (
            <PayeeCard
              resolvedName={payee.resolvedName}
              bankName={payee.bankName ?? payee.currency}
              accountMasked={payee.accountMasked}
              payeeKind={flow.payeeKind}
              verified
            />
          ) : (
            <div className="rounded-2xl border border-sun/40 bg-sun/10 p-4 text-xs text-ink-950">
              No verified payee configured yet. Complete Step 5 in{' '}
              <Link href={`/app/new?flowId=${flow.id}&step=5`} className="font-semibold text-river-700 underline">
                Flow setup
              </Link>{' '}
              before requesting payouts.
            </div>
          )}
        </div>
      </div>

      {/* Channel Attribution (?s=wa|qr|flyer|link) */}
      <section className="rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-950">
            <BarChart3 className="h-4 w-4 text-river-700" />
            Where contributions come from (`?s=` attribution)
          </h2>
          <button
            type="button"
            onClick={() => void copyLink('wa')}
            className="text-xs font-semibold text-river-700 hover:underline cursor-pointer"
          >
            Copy `?s=wa` link
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {overview.attribution.map((row) => {
            const val = BigInt(row.totalKobo || '0');
            const widthPct =
              maxAttrTotal > 0n ? Math.max(4, Number((val * 100n) / maxAttrTotal)) : 0;

            return (
              <div key={row.source} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-ink-950">
                    {ATTRIBUTION_LABELS[row.source] ?? row.source}{' '}
                    <span className="text-ink-400">({row.count})</span>
                  </span>
                  <span className="font-semibold text-ink-950 tabular-nums">
                    <MoneyAmount minor={row.totalKobo} currency={currency} />
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <div
                    className="h-full rounded-full bg-river-500 transition-[width] duration-300"
                    style={{ width: `${row.count > 0 ? widthPct : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Recent Activity Feed */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
          Latest verified entries
        </h2>
        {recentContributions.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-ink-600">
            Share your Flow link to receive your first contribution.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recentContributions.slice(0, 6).map((c) => (
              <ContributorRow
                key={c.id}
                displayName={c.displayName}
                anonymous={c.isAnonymous}
                amountMinor={c.amountKobo}
                currency={currency}
                timeAgo={formatRelativeTime(c.paidAt ?? c.createdAt)}
                message={c.message}
                badge={
                  c.source === 'CASH_RECORDED'
                    ? 'Cash'
                    : c.attributionSource
                      ? `?s=${c.attributionSource}`
                      : undefined
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
