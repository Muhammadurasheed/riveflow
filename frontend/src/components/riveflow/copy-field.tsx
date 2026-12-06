'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

interface CopyFieldProps {
  label?: string;
  value: string;
  className?: string;
}

export function CopyField({ label, value, className }: CopyFieldProps) {
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    showToast('Copied to clipboard');
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <p className="text-xs font-medium text-ink-600">{label}</p>}
      <div className="flex min-h-12 items-center justify-between gap-2 rounded-[12px] border border-line bg-surface-2 pl-3.5 pr-1.5">
        <span className="truncate text-sm font-medium text-ink-950 tabular-nums">{value}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={`Copy ${label ?? value}`}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-surface px-3 text-xs font-semibold text-ink-950 shadow-[var(--shadow-1)] hover:bg-paper cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" strokeWidth={1.75} />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-ink-600" strokeWidth={1.75} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
