'use client';

import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface PinPadInputProps {
  id?: string;
  label: string;
  value: string;
  onChange: (nextPin: string) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function PinPadInput({
  id = 'payout-pin',
  label,
  value,
  onChange,
  hint,
  error,
  disabled = false,
  autoFocus = false,
}: PinPadInputProps) {
  const [reveal, setReveal] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const digits = Array.from({ length: 4 }, (_, i) => value[i] ?? '');

  const focusCell = (index: number) => {
    const clamped = Math.max(0, Math.min(3, index));
    inputRefs.current[clamped]?.focus();
  };

  const setDigitAt = (index: number, digit: string) => {
    const chars = Array.from({ length: 4 }, (_, i) => value[i] ?? '');
    chars[index] = digit;
    onChange(chars.join('').slice(0, 4));
  };

  const handleCellChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      setDigitAt(index, '');
      return;
    }

    if (clean.length > 1) {
      const merged = (value.slice(0, index) + clean).replace(/\D/g, '').slice(0, 4);
      onChange(merged);
      focusCell(Math.min(3, merged.length));
      return;
    }

    setDigitAt(index, clean);
    if (index < 3) {
      focusCell(index + 1);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`${id}-0`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-950">
          <ShieldCheck className="h-4 w-4 text-river-700" />
          <span>{label}</span>
        </label>
        <button
          type="button"
          onClick={() => setReveal((prev) => !prev)}
          aria-pressed={reveal}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-ink-600 transition-colors hover:bg-surface-2 hover:text-ink-950"
        >
          {reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{reveal ? 'Hide' : 'Show'}</span>
        </button>
      </div>

      <div
        className="flex items-center gap-3"
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
          if (pasted.length > 0) {
            e.preventDefault();
            onChange(pasted);
            focusCell(Math.min(3, pasted.length - 1));
          }
        }}
      >
        {digits.map((digit, idx) => {
          const filled = digit.length === 1;
          const active = focusedIdx === idx;
          return (
            <div key={idx} className="relative flex-1 max-w-[64px]">
              <input
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                id={`${id}-${idx}`}
                type={reveal ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                disabled={disabled}
                autoFocus={autoFocus && idx === 0}
                aria-label={`${label} digit ${idx + 1} of 4`}
                value={digit}
                onFocus={() => setFocusedIdx(idx)}
                onBlur={() => setFocusedIdx((cur) => (cur === idx ? null : cur))}
                onChange={(e) => handleCellChange(idx, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace' && !digit && idx > 0) {
                    e.preventDefault();
                    setDigitAt(idx - 1, '');
                    focusCell(idx - 1);
                  } else if (e.key === 'ArrowLeft' && idx > 0) {
                    e.preventDefault();
                    focusCell(idx - 1);
                  } else if (e.key === 'ArrowRight' && idx < 3) {
                    e.preventDefault();
                    focusCell(idx + 1);
                  }
                }}
                className={cn(
                  'h-14 w-full rounded-2xl border text-center text-xl font-bold tracking-widest tabular-nums transition-all focus:outline-none',
                  error
                    ? 'border-danger bg-danger/5 text-danger'
                    : active
                      ? 'border-river-700 bg-surface ring-3 ring-river-500/20 text-ink-950'
                      : filled
                        ? 'border-river-500/60 bg-river-100/35 text-ink-950'
                        : 'border-line bg-surface-2/60 text-ink-950',
                  !reveal && filled && 'text-transparent caret-transparent select-none',
                )}
              />

              {/* Aesthetic obscured security dot when masked */}
              {!reveal && filled && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute inset-0 flex items-center justify-center',
                  )}
                >
                  <span className="h-3 w-3 rounded-full bg-river-700 shadow-[0_0_0_4px_rgba(11,93,99,0.14)] transition-transform duration-150" />
                </span>
              )}
            </div>
          );
        })}
      </div>

      {error ? (
        <p className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-ink-600">{hint}</p>
      ) : null}
    </div>
  );
}
