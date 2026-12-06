import { cn } from '@/lib/utils';

interface ProgressBarProps {
  percent: number;
  complete?: boolean;
  label: string;
  className?: string;
}

export function ProgressBar({ percent, complete = false, label, className }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn('h-3 w-full overflow-hidden rounded-full bg-surface-2', className)}
    >
      <div
        style={{ transform: `scaleX(${clamped / 100})` }}
        className={cn(
          'h-full w-full origin-left rounded-full transition-transform duration-500 ease-[cubic-bezier(0.05,0.7,0.1,1)]',
          complete ? 'bg-success' : 'bg-river-700',
        )}
      />
    </div>
  );
}
