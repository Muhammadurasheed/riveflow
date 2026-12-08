'use client';

import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'grid w-full grid-cols-4 rounded-full border border-line bg-surface-2 p-1 sm:inline-flex sm:w-auto',
        className,
      )}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.value)}
            className={cn(
              'min-h-10 cursor-pointer truncate rounded-full px-1.5 text-center text-xs font-medium whitespace-nowrap transition-[background-color,color,box-shadow] sm:px-4 sm:text-sm',
              selected
                ? 'bg-surface text-ink-950 shadow-[var(--shadow-1)]'
                : 'text-ink-600 hover:text-ink-950',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
