'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { MoneyAmount } from '@/components/ui/money-amount';
import { ProgressBar } from '@/components/ui/progress-bar';
import { CURRENCIES, formatMoneyText, type SupportedCurrency } from '@/lib/money';
import { RIVE_MOTION, useReducedMotionOrSaveData } from '@/lib/motion';
import { cn } from '@/lib/utils';

interface FlowVesselProps {
  raisedMinor: bigint | string;
  targetMinor?: bigint | string | null;
  currency?: SupportedCurrency;
  variant?: 'pill' | 'circle';
  forceReducedMotion?: boolean;
  labelSuffix?: string;
  className?: string;
}

function toBigIntSafe(v: bigint | string | null | undefined): bigint {
  if (v === null || v === undefined) return 0n;
  return typeof v === 'bigint' ? v : BigInt(v || '0');
}

export function FlowVessel({
  raisedMinor,
  targetMinor,
  currency = 'NGN',
  variant = 'pill',
  forceReducedMotion = false,
  labelSuffix,
  className,
}: FlowVesselProps) {
  const reduced = useReducedMotionOrSaveData(forceReducedMotion);
  const target = toBigIntSafe(targetMinor);
  const raised = toBigIntSafe(raisedMinor);

  const percent =
    target > 0n
      ? Math.min(100, Math.max(0, Number((raised * 10000n) / target) / 100))
      : raised > 0n
        ? 42
        : 0;
  const isComplete = target > 0n && raised >= target;

  const [displayMinor, setDisplayMinor] = useState<bigint>(raised);
  const [deltaCaption, setDeltaCaption] = useState<string | null>(null);
  const [rippleKey, setRippleKey] = useState(0);
  const prevRaisedRef = useRef<bigint>(raised);

  useEffect(() => {
    const prev = prevRaisedRef.current;
    if (raised === prev) {
      setDisplayMinor(raised);
      return;
    }

    const diff = raised - prev;
    prevRaisedRef.current = raised;

    if (diff > 0n) {
      setDeltaCaption(`+${formatMoneyText(diff, currency)} just landed`);
      setRippleKey((k) => k + 1);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([12, 40, 12]);
        } catch {
          // ignore browsers blocking vibrate
        }
      }
    }

    if (reduced) {
      setDisplayMinor(raised);
      const t = window.setTimeout(() => setDeltaCaption(null), 2600);
      return () => window.clearTimeout(t);
    }

    const start = performance.now();
    const duration = 900;
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      // ease-decel approximation
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const current = prev + BigInt(Math.round(Number(diff) * eased));
      setDisplayMinor(current);
      if (elapsed < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplayMinor(raised);
      }
    };

    raf = requestAnimationFrame(tick);
    const captionTimer = window.setTimeout(() => setDeltaCaption(null), 3200);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(captionTimer);
    };
  }, [raised, currency, reduced]);

  const ariaLabel =
    target > 0n
      ? `${formatMoneyText(raised, currency)} (${CURRENCIES[currency].name}) raised of ${formatMoneyText(target, currency)}, ${Math.round(percent)} percent`
      : `${formatMoneyText(raised, currency)} raised`;

  if (reduced) {
    return (
      <div
        role="region"
        aria-label={ariaLabel}
        className={cn(
          'rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-2)]',
          className,
        )}
      >
        <div className="flex items-baseline justify-between gap-4">
          <div className={cn('text-4xl font-bold tracking-tight', isComplete ? 'text-success' : 'text-ink-950')}>
            <MoneyAmount minor={displayMinor} currency={currency} hero />
          </div>
          {target > 0n && (
            <span className="text-sm font-semibold text-river-700 tabular-nums">
              {Math.round(percent)}%
            </span>
          )}
        </div>
        <ProgressBar
          percent={percent}
          complete={isComplete}
          label={ariaLabel}
          className="mt-4"
        />
        <p className="mt-2.5 text-sm text-ink-600 tabular-nums">
          {target > 0n ? `of ${formatMoneyText(target, currency)} target` : 'Open goal'}
          {labelSuffix ? ` · ${labelSuffix}` : ''}
        </p>
        {deltaCaption && (
          <p className="mt-2 text-xs font-semibold text-success">{deltaCaption}</p>
        )}
      </div>
    );
  }

  // Water translateY: 100% fill = 0%, 0% fill = 100%
  const waterOffsetPct = 100 - percent;

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className={cn('relative flex flex-col items-center', className)}
    >
      <div
        className={cn(
          'relative overflow-hidden border bg-surface shadow-[var(--shadow-2)] transition-[box-shadow,border-color] duration-500',
          isComplete
            ? 'border-success/50 ring-4 ring-river-500/20'
            : 'border-line',
          variant === 'circle'
            ? 'h-56 w-56 rounded-full'
            : 'h-64 w-full max-w-[300px] rounded-[999px]',
        )}
      >
        {/* Rising water container (transform-only GPU layer) */}
        <motion.div
          initial={false}
          animate={{ y: `${waterOffsetPct}%` }}
          transition={RIVE_MOTION.springs.vessel}
          className="absolute inset-0 will-change-transform"
        >
          {/* Solid water body */}
          <div
            className={cn(
              'absolute inset-x-0 top-3 bottom-[-40px]',
              isComplete
                ? 'bg-gradient-to-b from-river-500 to-success'
                : 'bg-gradient-to-b from-river-500/85 to-river-700',
            )}
          />

          {/* Dual sine-wave surface layers (flattened gently at 100%) */}
          {!isComplete && (
            <>
              <svg
                viewBox="0 0 400 24"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="animate-rive-wave-a absolute -top-2.5 left-0 h-6 w-[200%] text-river-500/55"
              >
                <path
                  fill="currentColor"
                  d="M0,12 C50,2 100,22 150,12 C200,2 250,22 300,12 C350,2 400,22 400,12 L400,24 L0,24 Z"
                />
              </svg>
              <svg
                viewBox="0 0 400 24"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="animate-rive-wave-b absolute -top-1.5 left-0 h-6 w-[200%] text-river-700/80"
              >
                <path
                  fill="currentColor"
                  d="M0,14 C60,24 120,4 180,14 C240,24 300,4 360,14 C380,18 395,16 400,14 L400,24 L0,24 Z"
                />
              </svg>
            </>
          )}

          {/* Waterline ripple ring on confirmed payment */}
          {rippleKey > 0 && (
            <span
              key={rippleKey}
              aria-hidden="true"
              className="animate-rive-ripple pointer-events-none absolute top-0 left-1/2 h-16 w-48 -translate-x-1/2 rounded-full border-2 border-river-100"
            />
          )}
        </motion.div>

        {/* Center legible readout chip */}
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 text-center">
          <div className="rounded-2xl bg-surface/88 px-4 py-3 backdrop-blur-md shadow-[var(--shadow-1)] border border-line/70">
            <div
              className={cn(
                'text-[2rem] leading-none font-bold tracking-tight',
                isComplete ? 'text-success' : 'text-ink-950',
              )}
            >
              <MoneyAmount minor={displayMinor} currency={currency} hero />
            </div>
            <p className="mt-1.5 text-xs font-medium text-ink-600 tabular-nums">
              {target > 0n
                ? `${Math.round(percent)}% of ${formatMoneyText(target, currency)}`
                : 'Open pot'}
            </p>
            {labelSuffix && (
              <p className="mt-0.5 text-[11px] text-ink-400 tabular-nums">{labelSuffix}</p>
            )}
          </div>
        </div>
      </div>

      {/* Live payment landing toast caption */}
      <div className="mt-3 min-h-6">
        <AnimatePresence mode="wait">
          {deltaCaption && (
            <motion.div
              key={deltaCaption}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: RIVE_MOTION.easeDecel }}
              className="rounded-full bg-success/12 px-3.5 py-1 text-xs font-semibold text-success tabular-nums"
            >
              {deltaCaption}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
