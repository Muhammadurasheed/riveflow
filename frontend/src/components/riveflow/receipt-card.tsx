import { CheckCircle2 } from 'lucide-react';
import { MoneyAmount } from '@/components/ui/money-amount';
import type { SupportedCurrency } from '@/lib/money';
import { cn } from '@/lib/utils';
import { QRBlock } from './qr-block';

interface ReceiptCardProps {
  receiptCode: string;
  reference: string;
  flowTitle: string;
  amountMinor: bigint | string;
  currency?: SupportedCurrency;
  paidAtLabel: string;
  contributorLabel?: string;
  verifyUrl: string;
  amountHidden?: boolean;
  className?: string;
}

export function ReceiptCard({
  receiptCode,
  reference,
  flowTitle,
  amountMinor,
  currency = 'NGN',
  paidAtLabel,
  contributorLabel,
  verifyUrl,
  amountHidden = false,
  className,
}: ReceiptCardProps) {
  return (
    <div
      className={cn(
        'rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-2)]',
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-dashed border-line pb-4">
        <div className="flex items-center gap-2 text-success">
          <CheckCircle2 className="h-5 w-5" strokeWidth={1.75} />
          <span className="text-sm font-semibold">Genuine RiveFlow Receipt</span>
        </div>
        <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-600 tabular-nums">
          {receiptCode}
        </span>
      </div>

      <div className="mt-5 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
        <div className="space-y-3">
          <div>
            <p className="text-xs text-ink-600">Shared obligation</p>
            <p className="text-base font-semibold text-ink-950">{flowTitle}</p>
          </div>

          <div>
            <p className="text-xs text-ink-600">Amount confirmed</p>
            <p className="text-3xl font-bold tracking-tight text-ink-950">
              {amountHidden ? (
                <span className="text-lg font-semibold text-ink-600">Amount hidden</span>
              ) : (
                <MoneyAmount minor={amountMinor} currency={currency} />
              )}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
            <div>
              <dt className="text-ink-400">Reference</dt>
              <dd className="font-medium text-ink-950 tabular-nums">{reference}</dd>
            </div>
            <div>
              <dt className="text-ink-400">Date</dt>
              <dd className="font-medium text-ink-950 tabular-nums">{paidAtLabel}</dd>
            </div>
            {contributorLabel && (
              <div className="col-span-2">
                <dt className="text-ink-400">From</dt>
                <dd className="font-medium text-ink-950">{contributorLabel}</dd>
              </div>
            )}
          </dl>
        </div>

        <QRBlock value={verifyUrl} size={116} showDownloads={false} />
      </div>
    </div>
  );
}
