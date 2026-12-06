'use client';

import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cn } from '@/lib/utils';

interface SwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Switch({
  id,
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
}: SwitchProps) {
  const switchId = id ?? label.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="flex min-h-12 items-center justify-between gap-4">
      <div className="space-y-0.5">
        <label htmlFor={switchId} className="block text-sm font-medium text-ink-950 cursor-pointer">
          {label}
        </label>
        {description && <p className="text-xs text-ink-600">{description}</p>}
      </div>
      <SwitchPrimitive.Root
        id={switchId}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-river-500 disabled:cursor-not-allowed disabled:opacity-50',
          checked ? 'bg-river-700' : 'bg-line',
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            'pointer-events-none block h-5 w-5 rounded-full bg-white shadow-[var(--shadow-1)] transition-transform duration-150',
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]',
          )}
        />
      </SwitchPrimitive.Root>
    </div>
  );
}
