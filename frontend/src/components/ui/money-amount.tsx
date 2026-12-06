import { CURRENCIES, splitMinorParts, type SupportedCurrency } from '@/lib/money';
import { cn } from '@/lib/utils';

interface MoneyAmountProps {
  minor: bigint | string | number;
  currency?: SupportedCurrency;
  showDecimals?: boolean;
  hero?: boolean;
  className?: string;
}

/**
 * Displays formatted currency in Inter with tabular-nums and a 0.6em baseline-raised symbol.
 */
export function MoneyAmount({
  minor,
  currency = 'NGN',
  showDecimals,
  hero = false,
  className,
}: MoneyAmountProps) {
  const { whole, decimals, isNegative } = splitMinorParts(minor, { showDecimals });
  const symbol = CURRENCIES[currency].symbol;

  return (
    <span className={cn('inline-flex items-baseline tabular-nums font-sans', className)}>
      {isNegative && <span>-</span>}
      <span
        className={cn(
          'mr-[0.06em] text-[0.6em] font-semibold',
          hero ? 'align-[0.26em]' : 'align-[0.18em]',
        )}
      >
        {symbol}
      </span>
      <span>{whole}</span>
      {decimals && <span className="opacity-75">{decimals}</span>}
    </span>
  );
}
