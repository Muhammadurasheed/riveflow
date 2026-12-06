'use client';

import {
  Award,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PublicLayout } from '@/components/layouts/public-layout';
import { ContributeSheet } from '@/components/public-flow/contribute-sheet';
import { PaymentTakeover } from '@/components/public-flow/payment-takeover';
import { FlowVessel } from '@/components/riveflow/flow-vessel';
import { Button } from '@/components/ui/button';
import { MoneyAmount } from '@/components/ui/money-amount';
import { StatusPill } from '@/components/ui/status-pill';
import { apiClient } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

type PublicMemberPortalDto = components['schemas']['PublicMemberPortalDto'];
type PublicFlowDto = components['schemas']['PublicFlowDto'];

export function MemberPortalView({
  initialPortal,
  publicFlow,
  rawToken,
}: {
  initialPortal: PublicMemberPortalDto;
  publicFlow: PublicFlowDto | null;
  rawToken: string;
}) {
  const [portal, setPortal] = useState(initialPortal);
  const [payOpen, setPayOpen] = useState(false);
  const [activeRef, setActiveRef] = useState<string | null>(null);

  const currency = (portal.currency as SupportedCurrency) || 'NGN';
  const remaining = BigInt(portal.remainingKobo || '0');
  const isCleared =
    portal.status === 'CLEARED' || portal.status === 'OVERPAID';

  const refreshPortal = async () => {
    const res = await apiClient.GET('/public/flows/{slug}/members/{token}', {
      params: { path: { slug: portal.flowSlug, token: rawToken } },
    });
    if (res.data) {
      setPortal(res.data);
    }
  };

  return (
    <PublicLayout
      rightSlot={
        <Link
          href={`/f/${encodeURIComponent(portal.flowSlug)}`}
          className="inline-flex min-h-12 items-center gap-1 px-3 text-sm font-medium text-ink-600 hover:text-ink-950"
        >
          View full Flow
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="space-y-2 text-center">
          <div className="flex justify-center">
            <StatusPill
              tone={
                isCleared
                  ? 'success'
                  : portal.status === 'PARTIAL'
                    ? 'river'
                    : 'warning'
              }
              label={portal.status}
            />
          </div>
          <h1 className="font-display text-3xl font-semibold text-ink-950">
            {isCleared ? `You are cleared, ${portal.memberName}!` : `Hi ${portal.memberName}`}
          </h1>
          <p className="text-sm text-ink-600">{portal.flowTitle}</p>
          {portal.deadlineAt && (
            <p className="inline-flex items-center gap-1.5 text-xs text-ink-400 tabular-nums">
              <CalendarClock className="h-3.5 w-3.5" />
              Target date: {formatShortDate(portal.deadlineAt)}
            </p>
          )}
        </div>

        {/* Circular Personal Vessel */}
        <div className="flex flex-col items-center rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
          <FlowVessel
            variant="circle"
            raisedMinor={portal.paidKobo}
            targetMinor={portal.shareKobo ?? portal.paidKobo}
            currency={currency}
          />

          <dl className="mt-5 grid w-full grid-cols-3 gap-2 rounded-2xl bg-surface-2 p-3 text-center text-xs">
            <div>
              <dt className="text-ink-400">Your share</dt>
              <dd className="mt-1 font-bold text-ink-950 tabular-nums">
                <MoneyAmount
                  minor={portal.shareKobo ?? portal.paidKobo}
                  currency={currency}
                />
              </dd>
            </div>
            <div>
              <dt className="text-ink-400">Paid</dt>
              <dd className="mt-1 font-bold text-success tabular-nums">
                <MoneyAmount minor={portal.paidKobo} currency={currency} />
              </dd>
            </div>
            <div>
              <dt className="text-ink-400">Remaining</dt>
              <dd className="mt-1 font-bold text-ink-950 tabular-nums">
                <MoneyAmount minor={portal.remainingKobo} currency={currency} />
              </dd>
            </div>
          </dl>

          {isCleared && portal.clearanceCode ? (
            <Link
              href={`/c/${encodeURIComponent(portal.clearanceCode)}`}
              className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-success px-6 text-sm font-semibold text-white"
            >
              <Award className="h-4 w-4" />
              View Clearance Certificate
            </Link>
          ) : (
            portal.flowStatus === 'ACTIVE' &&
            publicFlow && (
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="mt-5 w-full"
                onClick={() => setPayOpen(true)}
              >
                <ShieldCheck className="h-4 w-4" />
                {remaining > 0n ? (
                  <>
                    Pay remaining{' '}
                    <MoneyAmount minor={remaining} currency={currency} />
                  </>
                ) : (
                  'Make a payment'
                )}
              </Button>
            )
          )}
        </div>

        {/* Chronological Ledger Timeline (e.g. 50k -> 20k -> 30k) */}
        <section className="space-y-3 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
          <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
            Your Payment Timeline ({portal.timeline.length})
          </h2>

          {portal.timeline.length === 0 ? (
            <p className="text-sm text-ink-600">
              No payments recorded under your personal link yet. Partial payments automatically
              accumulate toward your share.
            </p>
          ) : (
            <div className="space-y-2.5">
              {portal.timeline.map((item) => (
                <div
                  key={item.contributionId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3.5 py-3"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                    <div>
                      <p className="text-sm font-bold text-ink-950 tabular-nums">
                        +<MoneyAmount minor={item.amountKobo} currency={currency} />
                      </p>
                      <p className="text-xs text-ink-400 tabular-nums">
                        {formatShortDate(item.paidAt)} ·{' '}
                        {item.kind === 'CASH_RECORDED' ? 'Cash logged' : item.reference}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/r/${encodeURIComponent(item.receiptCode)}`}
                    className="text-xs font-semibold text-river-700 hover:underline"
                  >
                    Receipt
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {portal.payeeName && (
          <p className="text-center text-xs text-ink-400">
            Verified payee: {portal.payeeName} ({portal.payeeMasked ?? ''})
          </p>
        )}
      </div>

      {publicFlow && (
        <ContributeSheet
          open={payOpen}
          onOpenChange={setPayOpen}
          flow={publicFlow}
          initialAmountMinor={remaining > 0n ? remaining.toString() : undefined}
          memberToken={rawToken}
          attributionSource="link"
          onStartProcessing={(rec) => setActiveRef(rec.reference)}
        />
      )}

      {activeRef && publicFlow && (
        <PaymentTakeover
          reference={activeRef}
          flow={publicFlow}
          onConfirmed={refreshPortal}
          onDismiss={() => setActiveRef(null)}
        />
      )}
    </PublicLayout>
  );
}
