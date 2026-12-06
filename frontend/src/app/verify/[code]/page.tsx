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

type PublicReceiptVerifyDto = components['schemas']['PublicReceiptVerifyDto'];

export const metadata: Metadata = {
  title: 'Verify RiveFlow Receipt',
  robots: { index: false, follow: false },
};

async function fetchReceipt(code: string): Promise<PublicReceiptVerifyDto | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/receipts/${encodeURIComponent(code)}/verify`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicReceiptVerifyDto;
  } catch {
    return null;
  }
}

export default async function VerifyReceiptPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const record = await fetchReceipt(code);

  if (!record) {
    notFound();
  }

  const currency = (record.currency as SupportedCurrency) || 'NGN';
  const confirmed = record.status === 'SUCCESS';

  return (
    <PublicLayout>
      <div className="space-y-6">
        <div className="rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-2)]">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
            <div className="flex items-center gap-3">
              <div
                className={
                  confirmed
                    ? 'flex h-12 w-12 items-center justify-center rounded-full bg-success/12 text-success'
                    : 'flex h-12 w-12 items-center justify-center rounded-full bg-sun/15 text-sun'
                }
              >
                {confirmed ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : record.status === 'PENDING' ? (
                  <Clock className="h-6 w-6" />
                ) : (
                  <ShieldAlert className="h-6 w-6" />
                )}
              </div>
              <div>
                <p className="text-xs font-semibold tracking-wider text-ink-600 uppercase">
                  QR Authenticity Check
                </p>
                <h1 className="font-display text-2xl font-semibold text-ink-950">
                  {confirmed
                    ? 'Genuine RiveFlow Receipt'
                    : `Receipt Status: ${record.status}`}
                </h1>
              </div>
            </div>
            <StatusPill
              tone={confirmed ? 'success' : 'warning'}
              label={record.receiptCode}
            />
          </div>

          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-ink-400">Flow</dt>
              <dd className="mt-0.5 font-semibold text-ink-950">{record.flowTitle}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Confirmed Amount</dt>
              <dd className="mt-0.5 text-lg font-bold text-ink-950 tabular-nums">
                {record.amountHidden || !record.amountKobo ? (
                  <span className="text-sm font-medium text-ink-600">
                    Hidden by contributor
                  </span>
                ) : (
                  <MoneyAmount minor={record.amountKobo} currency={currency} />
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Contributor</dt>
              <dd className="mt-0.5 font-medium text-ink-950">
                {record.isAnonymous ? 'Anonymous' : record.displayName}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Paid Date</dt>
              <dd className="mt-0.5 font-medium text-ink-950 tabular-nums">
                {formatShortDate(record.paidAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Transaction Reference</dt>
              <dd className="mt-0.5 font-medium text-ink-950 tabular-nums">
                {record.reference}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-400">Verified Payee</dt>
              <dd className="mt-0.5 font-medium text-ink-950">
                {record.payeeName
                  ? `${record.payeeName} (${record.payeeMasked ?? ''})`
                  : 'Held in Flow ledger'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/r/${encodeURIComponent(record.receiptCode)}`}
            className="text-sm font-medium text-ink-600 hover:text-ink-950"
          >
            View printable receipt card
          </Link>
          <Link
            href={`/f/${encodeURIComponent(record.flowSlug)}`}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-river-700 px-5 text-sm font-semibold text-white hover:bg-river-500"
          >
            Open Flow page
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
