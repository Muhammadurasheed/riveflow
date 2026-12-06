import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: ReactNode;
  sublabel?: string;
  className?: string;
}

export function StatCard({ label, value, sublabel, className }: StatCardProps) {
  return (
    <div
      className={cn(
        'rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-1)]',
        className,
      )}
    >
      <p className="text-xs font-medium text-ink-600">{label}</p>
      <div className="mt-1.5 text-xl font-bold tracking-tight text-ink-950 tabular-nums">
        {value}
      </div>
      {sublabel && <p className="mt-1 text-xs text-ink-400">{sublabel}</p>}
    </div>
  );
}
