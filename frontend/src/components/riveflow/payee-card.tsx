import { Building2, ShieldCheck } from 'lucide-react';
import { StatusPill } from '@/components/ui/status-pill';
import { cn } from '@/lib/utils';

interface PayeeCardProps {
  resolvedName: string;
  bankName: string;
  accountMasked: string;
  payeeKind?: 'INDIVIDUAL' | 'BUSINESS' | 'INSTITUTION';
  verified?: boolean;
  onExplain?: () => void;
  className?: string;
}

export function PayeeCard({
  resolvedName,
  bankName,
  accountMasked,
  payeeKind = 'INSTITUTION',
  verified = true,
  onExplain,
  className,
}: PayeeCardProps) {
  return (
    <div
      className={cn(
        'rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-1)]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-river-100 text-river-700">
            <Building2 className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-xs font-medium text-ink-600">
              {payeeKind === 'INDIVIDUAL' ? 'Verified recipient' : 'Paid directly to'}
            </p>
            <p className="text-base font-semibold text-ink-950">{resolvedName}</p>
            <p className="text-xs text-ink-600 tabular-nums">
              {bankName} · {accountMasked}
            </p>
          </div>
        </div>

        {verified && <StatusPill tone="river" label="Name verified" />}
      </div>

      {onExplain && (
        <button
          type="button"
          onClick={onExplain}
          className="mt-3 inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-river-700 hover:underline cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
          How RiveFlow verifies payee accounts
        </button>
      )}
    </div>
  );
}
