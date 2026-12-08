'use client';

import { Building2, Check, ChevronDown, RefreshCw, Search, Smartphone, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface InstitutionOption {
  name: string;
  slug: string;
  code: string;
  country: string;
  kind?: 'BANK' | 'MFB' | 'MOBILE_MONEY';
}

interface InstitutionComboboxProps {
  label: string;
  items: InstitutionOption[];
  value: string;
  onChange: (code: string) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isMobileMoney?: boolean;
}

const POPULAR_PRIORITY_TERMS = [
  'gtbank',
  'guaranty trust',
  'access bank',
  'zenith',
  'united bank for africa',
  'first bank',
  'opay',
  'paycom',
  'kuda',
  'moniepoint',
  'palmpay',
  'wema',
  'fidelity',
  'mtn',
  'safaricom',
];

function inferKind(item: InstitutionOption, isMobileMoney?: boolean): 'BANK' | 'MFB' | 'MOBILE_MONEY' {
  if (item.kind) return item.kind;
  if (isMobileMoney) return 'MOBILE_MONEY';
  if (/microfinance|\bmfb\b|opay|paycom|kuda|moniepoint|palmpay|carbon|vfd|rubies|eyowo|fairmoney|mint|sparkle/i.test(item.name)) {
    return 'MFB';
  }
  return 'BANK';
}

export function InstitutionCombobox({
  label,
  items,
  value,
  onChange,
  loading = false,
  error = null,
  onRetry,
  isMobileMoney = false,
}: InstitutionComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [kindFilter, setKindFilter] = useState<'ALL' | 'BANK' | 'MFB'>('ALL');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedItems = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        resolvedKind: inferKind(item, isMobileMoney),
      })),
    [items, isMobileMoney],
  );

  const selected = useMemo(
    () => normalizedItems.find((item) => item.code === value) ?? null,
    [normalizedItems, value],
  );

  const popularQuickPicks = useMemo(() => {
    if (normalizedItems.length === 0) return [];
    const picks: typeof normalizedItems = [];
    for (const term of POPULAR_PRIORITY_TERMS) {
      const match = normalizedItems.find(
        (b) =>
          b.name.toLowerCase().includes(term) &&
          !picks.some((existing) => existing.code === b.code),
      );
      if (match) picks.push(match);
      if (picks.length >= 6) break;
    }
    return picks;
  }, [normalizedItems]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return normalizedItems.filter((item) => {
      if (!isMobileMoney && kindFilter !== 'ALL' && item.resolvedKind !== kindFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q)
      );
    });
  }, [normalizedItems, query, kindFilter, isMobileMoney]);

  const hasMfbOptions = useMemo(
    () => normalizedItems.some((i) => i.resolvedKind === 'MFB'),
    [normalizedItems],
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [query, kindFilter, open]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selectItem = (code: string) => {
    onChange(code);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-sm font-medium text-ink-950">{label}</span>
        {normalizedItems.length > 0 && (
          <span className="text-[11px] font-medium text-ink-600 tabular-nums">
            {normalizedItems.length} {isMobileMoney ? 'operators' : 'banks & MFBs'} loaded
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex min-h-12 items-center gap-2.5 rounded-[12px] border border-line bg-surface-2 px-3.5 text-sm text-ink-600">
          <RefreshCw className="h-4 w-4 animate-spin text-river-700" />
          <span>Loading verified Kora institution directory…</span>
        </div>
      ) : error && normalizedItems.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sun/45 bg-sun/12 p-3.5 text-xs text-ink-950">
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-surface px-3 font-semibold text-river-700 shadow-[var(--shadow-1)] hover:bg-surface-2"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
        </div>
      ) : (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-haspopup="listbox"
            onClick={() => setOpen((prev) => !prev)}
            className={cn(
              'flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] border bg-surface px-3.5 py-2 text-left transition-colors',
              open ? 'border-river-700 ring-2 ring-river-500/20' : 'border-line hover:border-ink-400',
            )}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {isMobileMoney ? (
                <Smartphone className="h-4 w-4 shrink-0 text-river-700" />
              ) : (
                <Building2 className="h-4 w-4 shrink-0 text-river-700" />
              )}
              {selected ? (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium text-ink-950">
                    {selected.name}
                  </span>
                  <span className="shrink-0 rounded-md bg-river-100 px-1.5 py-0.5 text-[10px] font-semibold text-river-700">
                    {selected.resolvedKind === 'MFB'
                      ? 'MFB'
                      : selected.resolvedKind === 'MOBILE_MONEY'
                        ? 'MoMo'
                        : 'Bank'}
                  </span>
                </div>
              ) : (
                <span className="truncate text-sm text-ink-400">
                  {isMobileMoney
                    ? 'Search mobile money operator…'
                    : 'Search any bank or MFB (e.g. OPay, Kuda, GTBank, Access)…'}
                </span>
              )}
            </div>
            <ChevronDown
              className={cn(
                'h-4 w-4 shrink-0 text-ink-600 transition-transform duration-150',
                open && 'rotate-180',
              )}
            />
          </button>

          {open && (
            <div
              role="dialog"
              aria-label={label}
              className="absolute z-40 mt-1.5 w-full overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-3)]"
            >
              {/* Search bar */}
              <div className="border-b border-line bg-surface p-2.5">
                <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 focus-within:border-river-700 focus-within:bg-surface">
                  <Search className="h-4 w-4 shrink-0 text-ink-600" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setOpen(false);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActiveIdx((i) => Math.max(0, i - 1));
                      } else if (e.key === 'Enter' && filtered[activeIdx]) {
                        e.preventDefault();
                        selectItem(filtered[activeIdx].code);
                      }
                    }}
                    placeholder={
                      isMobileMoney
                        ? 'Filter mobile money operators…'
                        : 'Search banks, microfinance banks, or wallets…'
                    }
                    className="h-10 w-full bg-transparent text-sm text-ink-950 placeholder:text-ink-400 focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setQuery('')}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-ink-600 hover:bg-surface-2"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Type filter tabs when MFBs exist */}
                {!isMobileMoney && hasMfbOptions && (
                  <div className="mt-2 flex items-center gap-1.5">
                    {(
                      [
                        { id: 'ALL' as const, label: `All (${normalizedItems.length})` },
                        {
                          id: 'BANK' as const,
                          label: `Banks (${normalizedItems.filter((i) => i.resolvedKind === 'BANK').length})`,
                        },
                        {
                          id: 'MFB' as const,
                          label: `MFBs & Digital (${normalizedItems.filter((i) => i.resolvedKind === 'MFB').length})`,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setKindFilter(tab.id)}
                        className={cn(
                          'cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                          kindFilter === tab.id
                            ? 'bg-river-700 text-white dark:text-[#071317]'
                            : 'bg-surface-2 text-ink-600 hover:text-ink-950',
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick picks when query is empty */}
                {!query.trim() && kindFilter === 'ALL' && popularQuickPicks.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {popularQuickPicks.map((pick) => (
                      <button
                        key={pick.code}
                        type="button"
                        onClick={() => selectItem(pick.code)}
                        className={cn(
                          'cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                          pick.code === value
                            ? 'border-river-700 bg-river-100 text-river-700'
                            : 'border-line bg-surface text-ink-600 hover:border-river-500 hover:text-ink-950',
                        )}
                      >
                        {pick.name.replace(/\s+Nigeria.*|\s+Plc.*|\s+Limited.*/i, '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Scrollable Results */}
              <ul
                role="listbox"
                className="max-h-64 overflow-y-auto divide-y divide-line/60 p-1.5"
              >
                {filtered.length === 0 ? (
                  <li className="px-3 py-6 text-center text-xs text-ink-600">
                    No matching institution found for &ldquo;{query}&rdquo;.
                  </li>
                ) : (
                  filtered.slice(0, 120).map((item, idx) => {
                    const isSelected = item.code === value;
                    const isActive = idx === activeIdx;
                    return (
                      <li key={`${item.code}-${item.slug}`} role="option" aria-selected={isSelected}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => selectItem(item.code)}
                          className={cn(
                            'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors',
                            isSelected
                              ? 'bg-river-100/80 text-river-700'
                              : isActive
                                ? 'bg-surface-2 text-ink-950'
                                : 'text-ink-950 hover:bg-surface-2',
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{item.name}</p>
                            <p className="text-[11px] text-ink-400 tabular-nums">
                              Code {item.code}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-600">
                              {item.resolvedKind === 'MFB'
                                ? 'MFB'
                                : item.resolvedKind === 'MOBILE_MONEY'
                                  ? 'MoMo'
                                  : 'Bank'}
                            </span>
                            {isSelected && <Check className="h-4 w-4 text-river-700" />}
                          </div>
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
