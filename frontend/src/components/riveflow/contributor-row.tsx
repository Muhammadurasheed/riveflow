import { MessageSquare } from 'lucide-react';
import { AvatarInitials } from '@/components/ui/avatar-initials';
import { MoneyAmount } from '@/components/ui/money-amount';
import type { SupportedCurrency } from '@/lib/money';
import { cn } from '@/lib/utils';

interface ContributorRowProps {
  displayName: string;
  anonymous?: boolean;
  amountMinor?: bigint | string | null;
  currency?: SupportedCurrency;
  timeAgo: string;
  message?: string | null;
  badge?: string | null;
  onClick?: () => void;
  className?: string;
}

export function ContributorRow({
  displayName,
  anonymous = false,
  amountMinor,
  currency = 'NGN',
  timeAgo,
  message,
  badge,
  onClick,
  className,
}: ContributorRowProps) {
  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex w-full items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left transition-colors',
        onClick && 'cursor-pointer hover:bg-surface-2',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <AvatarInitials name={displayName} anonymous={anonymous} />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold text-ink-950">
              {anonymous ? 'Anonymous' : displayName}
            </span>
            {badge && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-600">
                {badge}
              </span>
            )}
          </div>
          <p className="text-xs text-ink-400">{timeAgo}</p>
          {message && (
            <p className="flex items-start gap-1.5 pt-0.5 text-xs leading-relaxed text-ink-600">
              <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400" strokeWidth={1.75} />
              <span>{message}</span>
            </p>
          )}
        </div>
      </div>

      <div className="shrink-0 text-right">
        {amountMinor !== null && amountMinor !== undefined ? (
          <span className="text-sm font-bold text-ink-950 tabular-nums">
            <MoneyAmount minor={amountMinor} currency={currency} />
          </span>
        ) : (
          <span className="text-xs font-medium text-ink-600">contributed</span>
        )}
      </div>
    </Tag>
  );
}
