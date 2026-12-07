import { ArrowLeft, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicLayout } from '@/components/layouts/public-layout';
import { PrintReceiptButton } from '@/components/public-flow/print-receipt-button';
import { QRBlock } from '@/components/riveflow/qr-block';
import { ReceiptCard } from '@/components/riveflow/receipt-card';
import { StatusPill } from '@/components/ui/status-pill';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

type PublicReceiptVerifyDto = components['schemas']['PublicReceiptVerifyDto'];

export const metadata: Metadata = {
  title: 'Contribution Receipt | RiveFlow',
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

export default async function PublicReceiptPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const receipt = await fetchReceipt(code);

  if (!receipt) {
    notFound();
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://riveflow.live').replace(
    /\/+$/,
    '',
  );
  const verifyUrl = `${appUrl}/verify/${encodeURIComponent(receipt.receiptCode)}`;
  const currency = (receipt.currency as SupportedCurrency) || 'NGN';

  return (
    <PublicLayout
      rightSlot={
        <Link
          href={`/f/${encodeURIComponent(receipt.flowSlug)}`}
          className="inline-flex min-h-12 items-center gap-1.5 px-3 text-sm font-medium text-ink-600 hover:text-ink-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Flow
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
              Verified Receipt
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-ink-950">
              {receipt.flowTitle}
            </h1>
          </div>
          <StatusPill
            tone={receipt.status === 'SUCCESS' ? 'success' : 'warning'}
            label={receipt.status}
          />
        </div>

        <ReceiptCard
          receiptCode={receipt.receiptCode}
          reference={receipt.reference}
          flowTitle={receipt.flowTitle}
          amountMinor={receipt.amountKobo ?? '0'}
          currency={currency}
          amountHidden={receipt.amountHidden}
          paidAtLabel={formatShortDate(receipt.paidAt)}
          contributorLabel={receipt.isAnonymous ? 'Anonymous' : receipt.displayName}
          verifyUrl={verifyUrl}
        />

        <div className="flex flex-col items-center justify-between gap-5 rounded-[20px] border border-line bg-surface p-5 sm:flex-row">
          <div className="space-y-2 text-sm text-ink-600">
            <p className="flex items-center gap-2 font-semibold text-ink-950">
              <ShieldCheck className="h-4 w-4 text-river-700" />
              Payee verification
            </p>
            <p>
              {receipt.payeeName
                ? `${receipt.payeeName} (${receipt.payeeMasked ?? ''})`
                : 'Destination payee pending verification'}
            </p>
            <p className="text-xs text-ink-400">
              Paid via {receipt.paymentChannel ?? receipt.source} ({receipt.paymentCurrency})
            </p>
            <div className="pt-2">
              <PrintReceiptButton />
            </div>
          </div>

          <QRBlock
            value={verifyUrl}
            size={136}
            fileName={`riveflow-receipt-${receipt.receiptCode}`}
          />
        </div>
      </div>
    </PublicLayout>
  );
}
