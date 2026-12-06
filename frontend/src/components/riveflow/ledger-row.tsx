import { ArrowDownLeft, ArrowUpRight, HandCoins } from 'lucide-react';
import { MoneyAmount } from '@/components/ui/money-amount';
import type { SupportedCurrency } from '@/lib/money';
import { cn } from '@/lib/utils';

interface LedgerRowProps {
  type: 'CREDIT' | 'DEBIT';
  kind: 'CONTRIBUTION' | 'CASH_RECORDED' | 'PAYOUT' | 'PAYOUT_REVERSAL' | 'REFUND' | 'FEE' | 'ADJUSTMENT';
  title: string;
  subtitle: string;
  amountMinor: bigint | string;
  balanceAfterMinor: bigint | string;
  currency?: SupportedCurrency;
  paymentChannel?: string;
  className?: string;
}

export function LedgerRow({
  type,
  kind,
  title,
  subtitle,
  amountMinor,
  balanceAfterMinor,
  currency = 'NGN',
  paymentChannel,
  className,
}: LedgerRowProps) {
  const isCash = kind === 'CASH_RECORDED';
  const isCredit = type === 'CREDIT';

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 rounded-2xl border p-3.5',
        isCash ? 'border-sun/35 bg-sun/8' : 'border-line bg-surface',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
            isCash
              ? 'bg-sun/20 text-ink-950 dark:text-sun'
              : isCredit
                ? 'bg-success/12 text-success'
                : 'bg-river-100 text-river-700',
          )}
        >
          {isCash ? (
            <HandCoins className="h-4 w-4" strokeWidth={1.75} />
          ) : isCredit ? (
            <ArrowDownLeft className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
          )}
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-ink-950">{title}</p>
            {paymentChannel && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-600">
                via {paymentChannel}
              </span>
            )}
          </div>
          <p className="truncate text-xs text-ink-600">{subtitle}</p>
        </div>
      </div>

      <div className="shrink-0 text-right">
        <p
          className={cn(
            'text-sm font-bold tabular-nums',
            isCredit ? 'text-success' : 'text-ink-950',
          )}
        >
          {isCredit ? '+' : '-'}
          <MoneyAmount minor={amountMinor} currency={currency} />
        </p>
        <p className="text-[11px] text-ink-400 tabular-nums">
          Bal <MoneyAmount minor={balanceAfterMinor} currency={currency} />
        </p>
      </div>
    </div>
  );
}
