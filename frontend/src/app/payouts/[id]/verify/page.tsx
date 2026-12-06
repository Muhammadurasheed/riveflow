import { ArrowRight, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicLayout } from '@/components/layouts/public-layout';
import { MoneyAmount } from '@/components/ui/money-amount';
import { StatusPill } from '@/components/ui/status-pill';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

type PublicPayoutVerifyDto = components['schemas']['PublicPayoutVerifyDto'];

export const metadata: Metadata = {
  title: 'Verify Payout Statement — RiveFlow',
  robots: { index: false, follow: false },
};

async function fetchPayoutVerify(id: string): Promise<PublicPayoutVerifyDto | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/payouts/${encodeURIComponent(id)}/verify`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicPayoutVerifyDto;
  } catch {
    return null;
  }
}

export default async function PublicPayoutVerifyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const record = await fetchPayoutVerify(id);

  if (!record) {
    notFound();
  }

  const currency = (record.currency as SupportedCurrency) || 'NGN';
  const paid = record.status === 'PAID';

  return (
    <PublicLayout>
      <div className="space-y-6">
        <div className="rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-2)]">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
            <div className="flex items-center gap-3">
              <div
                className={
                  paid
                    ? 'flex h-12 w-12 items-center justify-center rounded-full bg-success/12 text-success'
                    : 'flex h-12 w-12 items-center justify-center rounded-full bg-sun/15 text-sun'
                }
              >
                {paid ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : record.status === 'PROCESSING' ? (
                  <Clock className="h-6 w-6" />
                ) : (
                  <ShieldAlert className="h-6 w-6" />
                )}
              </div>
              <div>
                <p className="text-xs font-semibold tracking-wider text-ink-600 uppercase">
                  RiveFlow Payout Verification
                </p>
                <h1 className="font-display text-2xl font-semibold text-ink-950">
                  {paid ? 'Verified Disbursement' : `Payout Status: ${record.status}`}
                </h1>
              </div>
            </div>
            <StatusPill tone={paid ? 'success' : 'warning'} label={record.status} />
          </div>

          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-400">Flow</dt>
              <dd className="mt-0.5 font-semibold text-ink-950">{record.flowTitle}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Amount Disbursed</dt>
              <dd className="mt-0.5 text-lg font-bold text-ink-950 tabular-nums">
                <MoneyAmount minor={record.amountKobo} currency={currency} />
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-ink-400">Stated Purpose</dt>
              <dd className="mt-0.5 font-medium text-ink-950">{record.purpose}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Verified Recipient</dt>
              <dd className="mt-0.5 font-medium text-ink-950">
                {record.payeeName} ({record.payeeBank ?? ''} · {record.payeeMasked})
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Paid Date</dt>
              <dd className="mt-0.5 font-medium text-ink-950 tabular-nums">
                {formatShortDate(record.paidAt)}
              </dd>
            </div>
            {record.koraPayoutRef && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-ink-400">Kora Transfer Reference</dt>
                <dd className="mt-0.5 font-medium text-ink-950 tabular-nums">
                  {record.koraPayoutRef}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <Link
          href={`/f/${encodeURIComponent(record.flowSlug)}`}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-river-700 px-5 text-sm font-semibold text-white"
        >
          View Flow Transparency Ledger
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </PublicLayout>
  );
}
