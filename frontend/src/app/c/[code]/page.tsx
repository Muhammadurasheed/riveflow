import { ArrowLeft, Award, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicLayout } from '@/components/layouts/public-layout';
import { ClearancePdfButton } from '@/components/public-flow/clearance-pdf-button';
import { PrintReceiptButton } from '@/components/public-flow/print-receipt-button';
import { QRBlock } from '@/components/riveflow/qr-block';
import { MoneyAmount } from '@/components/ui/money-amount';
import { StatusPill } from '@/components/ui/status-pill';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

type PublicClearanceDto = components['schemas']['PublicClearanceDto'];

export const metadata: Metadata = {
  title: 'Clearance Certificate — RiveFlow',
  robots: { index: false, follow: false },
};

async function fetchClearance(code: string): Promise<PublicClearanceDto | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/clearance/${encodeURIComponent(code)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicClearanceDto;
  } catch {
    return null;
  }
}

export default async function ClearanceCertificatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const cert = await fetchClearance(code);

  if (!cert) {
    notFound();
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://riveflow.live').replace(
    /\/+$/,
    '',
  );
  const verifyUrl = `${appUrl}/c/${encodeURIComponent(cert.code)}`;
  const currency = (cert.currency as SupportedCurrency) || 'NGN';

  return (
    <PublicLayout
      rightSlot={
        <Link
          href={`/f/${encodeURIComponent(cert.flowSlug)}`}
          className="inline-flex min-h-12 items-center gap-1.5 px-3 text-sm font-medium text-ink-600 hover:text-ink-950"
        >
          <ArrowLeft className="h-4 w-4" />
          View Flow
        </Link>
      }
    >
      <div className="space-y-6">
        <article className="relative overflow-hidden rounded-[28px] border border-river-500/35 bg-surface p-6 shadow-[var(--shadow-3)] sm:p-8">
          {/* I17 guilloche archival border at subtle 6% opacity */}
          <Image
            src="/images/i17-certificate-frame.png"
            alt=""
            fill
            aria-hidden="true"
            className="pointer-events-none object-cover opacity-[0.06]"
          />

          <div className="relative z-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-2 text-river-700">
                <Award className="h-5 w-5" />
                <span className="text-xs font-bold tracking-wider uppercase">
                  RiveFlow Clearance Certificate
                </span>
              </div>
              <StatusPill tone="success" label="Cleared ✓" />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-ink-600 uppercase">
                Awarded to
              </p>
              <h1 className="font-display text-3xl font-semibold text-ink-950 sm:text-4xl">
                {cert.memberName}
              </h1>
              <p className="text-sm text-ink-600">
                Fulfilled shared contribution obligation for{' '}
                <strong className="text-ink-950">{cert.flowTitle}</strong>.
              </p>
            </div>

            <dl className="grid gap-4 rounded-2xl border border-line bg-surface-2/80 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-ink-400">Confirmed Paid</dt>
                <dd className="mt-1 text-xl font-bold text-success tabular-nums">
                  <MoneyAmount minor={cert.paidKobo} currency={currency} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-400">Assigned Share</dt>
                <dd className="mt-1 text-xl font-bold text-ink-950 tabular-nums">
                  <MoneyAmount
                    minor={cert.shareKobo ?? cert.paidKobo}
                    currency={currency}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-400">Cleared Date</dt>
                <dd className="mt-1 font-medium text-ink-950 tabular-nums">
                  {formatShortDate(cert.clearedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-400">Verified Payee</dt>
                <dd className="mt-1 flex items-center gap-1 font-medium text-ink-950">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-river-700" />
                  <span>
                    {cert.payeeName
                      ? `${cert.payeeName} (${cert.payeeMasked ?? ''})`
                      : cert.organiserName}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="flex flex-col items-center justify-between gap-5 border-t border-line pt-5 sm:flex-row">
              <div className="space-y-3">
                <p className="text-xs text-ink-400 tabular-nums">
                  Certificate ID: <strong className="text-ink-950">{cert.code}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  <ClearancePdfButton
                    code={cert.code}
                    memberName={cert.memberName}
                    flowTitle={cert.flowTitle}
                    currency={currency}
                    paidKobo={cert.paidKobo}
                    shareKobo={cert.shareKobo}
                    organiserName={cert.organiserName}
                    payeeName={cert.payeeName}
                    payeeMasked={cert.payeeMasked}
                    clearedAt={cert.clearedAt}
                    verifyUrl={verifyUrl}
                  />
                  <PrintReceiptButton label="Print" />
                </div>
              </div>

              <QRBlock
                value={verifyUrl}
                size={120}
                fileName={`riveflow-clearance-${cert.code}`}
                showDownloads={false}
              />
            </div>
          </div>
        </article>
      </div>
    </PublicLayout>
  );
}
