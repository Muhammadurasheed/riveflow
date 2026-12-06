'use client';

import { useState } from 'react';
import { CURRENCIES, formatMoneyText, parseMajorToMinor, type SupportedCurrency } from '@/lib/money';
import { cn } from '@/lib/utils';

interface AmountInputProps {
  id?: string;
  label?: string;
  valueMinor: string;
  onChangeMinor: (minor: string) => void;
  currency?: SupportedCurrency;
  onCurrencyChange?: (currency: SupportedCurrency) => void;
  availableCurrencies?: SupportedCurrency[];
  quickAmountsMinor?: number[];
  error?: string;
  hint?: string;
  disabled?: boolean;
}

function formatInputValue(minorStr: string): string {
  if (!minorStr || minorStr === '0') return '';
  const minor = BigInt(minorStr);
  const whole = minor / 100n;
  const frac = minor % 100n;
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac === 0n ? wholeFormatted : `${wholeFormatted}.${frac.toString().padStart(2, '0')}`;
}

export function AmountInput({
  id = 'amount-input',
  label,
  valueMinor,
  onChangeMinor,
  currency = 'NGN',
  onCurrencyChange,
  availableCurrencies,
  quickAmountsMinor = [200000, 500000, 1000000],
  error,
  hint,
  disabled = false,
}: AmountInputProps) {
  const [rawText, setRawText] = useState(() => formatInputValue(valueMinor));
  const [focused, setFocused] = useState(false);

  const displayValue = focused ? rawText : formatInputValue(valueMinor);
  const cfg = CURRENCIES[currency];

  const handleChange = (next: string) => {
    const sanitized = next.replace(/[^0-9.]/g, '');
    const parts = sanitized.split('.');
    const normalized =
      parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : sanitized;

    const [whole = '', dec] = normalized.split('.');
    const cleanWhole = whole.replace(/^0+(?=\d)/, '');
    const wholeWithCommas = cleanWhole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const formatted =
      dec !== undefined ? `${wholeWithCommas || '0'}.${dec.slice(0, 2)}` : wholeWithCommas;

    setRawText(formatted);
    onChangeMinor(parseMajorToMinor(normalized).toString());
  };

  return (
    <div className="space-y-2">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-ink-950">
          {label}
        </label>
      )}

      <div
        className={cn(
          'flex min-h-14 items-center gap-2 rounded-[12px] border bg-surface px-3.5 transition-colors',
          error ? 'border-danger' : 'border-line focus-within:border-river-700',
          disabled && 'opacity-60',
        )}
      >
        <span className="text-[0.95em] font-semibold text-ink-600 select-none">
          {cfg.symbol}
        </span>

        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          value={displayValue}
          placeholder="0"
          onFocus={() => {
            setFocused(true);
            setRawText(formatInputValue(valueMinor));
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => handleChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className="w-full min-w-0 bg-transparent py-2 text-2xl font-bold tracking-tight text-ink-950 tabular-nums placeholder:text-ink-400 focus:outline-none"
        />

        {availableCurrencies && availableCurrencies.length > 1 && onCurrencyChange ? (
          <select
            aria-label="Payment currency"
            value={currency}
            disabled={disabled}
            onChange={(e) => onCurrencyChange(e.target.value as SupportedCurrency)}
            className="min-h-10 rounded-full border border-line bg-surface-2 px-3 text-xs font-semibold text-ink-950 focus:outline-2 focus:outline-river-500"
          >
            {availableCurrencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        ) : (
          <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-ink-600">
            {currency}
          </span>
        )}
      </div>

      {quickAmountsMinor.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quickAmountsMinor.map((chipMinor) => {
            const active = valueMinor === chipMinor.toString();
            return (
              <button
                key={chipMinor}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const str = chipMinor.toString();
                  onChangeMinor(str);
                  setRawText(formatInputValue(str));
                }}
                className={cn(
                  'min-h-12 rounded-full border px-3.5 text-sm font-medium tabular-nums transition-colors cursor-pointer',
                  active
                    ? 'border-river-700 bg-river-100 text-river-700'
                    : 'border-line bg-surface text-ink-600 hover:bg-surface-2',
                )}
              >
                {formatMoneyText(BigInt(chipMinor), currency)}
              </button>
            );
          })}
        </div>
      )}

      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
