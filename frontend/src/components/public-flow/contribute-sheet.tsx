'use client';

import {
  AlertCircle,
  Eye,
  EyeOff,
  Globe,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { AmountInput } from '@/components/ui/amount-input';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { Switch } from '@/components/ui/switch';
import { apiClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import {
  loadKoraCheckoutScript,
  openKoraCheckoutModal,
  savePendingContribution,
} from '@/lib/kora-client';
import {
  CURRENCIES,
  calculateFeePreview,
  formatMoneyText,
  type SupportedCurrency,
} from '@/lib/money';
import { cn } from '@/lib/utils';

type PublicFlowDto = components['schemas']['PublicFlowDto'];
type QuoteResponseDto = components['schemas']['QuoteContributionResponseDto'];
type CreateContributionResponseDto =
  components['schemas']['CreateContributionResponseDto'];
type IdentityMode =
  components['schemas']['CreateContributionDto']['identityMode'];

const PRIVACY_OPTIONS: Array<{
  mode: IdentityMode;
  title: string;
  subtitle: string;
}> = [
  {
    mode: 'PUBLIC_NAME',
    title: 'Show my full name',
    subtitle: 'Visible on the Flow feed and to the organiser.',
  },
  {
    mode: 'FIRST_NAME',
    title: 'First name & initial',
    subtitle: 'Public sees e.g. "Amina O."; organiser sees full details.',
  },
  {
    mode: 'ANON_TO_PUBLIC',
    title: 'Anonymous to public',
    subtitle: 'Public sees "Anonymous"; organiser sees your name for tracking.',
  },
  {
    mode: 'ANON_TO_ALL',
    title: 'Fully anonymous',
    subtitle: 'Both public and organiser see "Anonymous". Receipt still emailed.',
  },
];

function previewFirstNameInitial(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Amina O.';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

interface ContributeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flow: PublicFlowDto;
  initialAmountMinor?: string;
  memberToken?: string;
  attributionSource?: 'wa' | 'qr' | 'flyer' | 'link';
  onStartProcessing: (record: {
    reference: string;
    receiptCode: string;
    amountKobo: string;
    currency: string;
  }) => void;
}

export function ContributeSheet({
  open,
  onOpenChange,
  flow,
  initialAmountMinor,
  memberToken,
  attributionSource = 'link',
  onStartProcessing,
}: ContributeSheetProps) {
  const flowCurrency = (flow.currency as SupportedCurrency) || 'NGN';
  const supportedCurrencies = useMemo(() => {
    const raw = flow.acceptedPaymentCurrencies?.length
      ? flow.acceptedPaymentCurrencies
      : [flowCurrency];
    return Array.from(new Set([flowCurrency, ...raw])).filter(
      (c): c is SupportedCurrency => c in CURRENCIES,
    );
  }, [flow.acceptedPaymentCurrencies, flowCurrency]);

  const defaultAmount =
    initialAmountMinor ??
    String(flow.suggestedAmounts?.[1] ?? flow.suggestedAmounts?.[0] ?? 500_000);

  const [amountMinor, setAmountMinor] = useState(defaultAmount);
  const [paymentCurrency, setPaymentCurrency] =
    useState<SupportedCurrency>(flowCurrency);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [identityMode, setIdentityMode] = useState<IdentityMode>('PUBLIC_NAME');
  const [amountHidden, setAmountHidden] = useState(false);
  const [message, setMessage] = useState('');
  const [passcode, setPasscode] = useState('');
  const [quote, setQuote] = useState<QuoteResponseDto | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch authoritative server fee & FX quote whenever amount or payment currency changes.
  useEffect(() => {
    if (!open) return;
    const numeric = BigInt(amountMinor || '0');
    if (numeric <= 0n) {
      setQuote(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setQuoting(true);
      try {
        const res = await apiClient.POST('/public/flows/{slug}/quote', {
          params: { path: { slug: flow.slug } },
          body: {
            amountKobo: numeric.toString(),
            paymentCurrency,
          },
        });
        if (!cancelled && res.data) {
          setQuote(res.data);
        }
      } catch {
        // local optimistic preview handles display cleanly if network lags
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, amountMinor, paymentCurrency, flow.slug]);

  const safeMinor = BigInt(amountMinor || '0');
  const minMinor = BigInt(flow.minContributionKobo || '50000');
  const localPreview = calculateFeePreview(safeMinor, flowCurrency, flow.feePayer);

  const previewPublicLabel = useMemo(() => {
    if (flow.ledgerVisibility === 'TOTALS_ONLY') {
      return 'Totals only: individual names and amounts stay private';
    }
    const showName =
      flow.ledgerVisibility === 'FULL' ||
      flow.ledgerVisibility === 'NAMES_ONLY';
    const showAmount =
      !amountHidden &&
      (flow.ledgerVisibility === 'FULL' ||
        flow.ledgerVisibility === 'AMOUNTS_ONLY');

    let nameText = 'Anonymous';
    if (showName) {
      if (identityMode === 'PUBLIC_NAME') {
        nameText = displayName.trim() || 'Amina Omodara';
      } else if (identityMode === 'FIRST_NAME') {
        nameText = previewFirstNameInitial(displayName || 'Amina Omodara');
      }
    }

    const amtText = showAmount
      ? formatMoneyText(safeMinor > 0n ? safeMinor : 500_000n, flowCurrency)
      : 'amount hidden';

    return `Public sees: ${nameText} · ${amtText}`;
  }, [flow.ledgerVisibility, identityMode, displayName, amountHidden, safeMinor, flowCurrency]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (safeMinor < minMinor) {
      setError(
        `Minimum contribution for this Flow is ${formatMoneyText(minMinor, flowCurrency)}.`,
      );
      return;
    }
    if (!displayName.trim()) {
      setError('Enter your name (or a nickname if giving anonymously).');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address so we can send your QR receipt.');
      return;
    }
    if (flow.hasPasscode && !passcode.trim()) {
      setError('Enter the Flow passcode to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://riveflow.live';
      const redirectUrl = `${origin}/f/${encodeURIComponent(flow.slug)}`;

      const raw = await apiClient.POST('/public/flows/{slug}/contributions', {
        params: { path: { slug: flow.slug } },
        body: {
          amountKobo: safeMinor.toString(),
          paymentCurrency,
          contributorEmail: email.trim().toLowerCase(),
          displayName: displayName.trim(),
          identityMode,
          amountHidden,
          message: flow.showMessages && message.trim() ? message.trim() : undefined,
          passcode: flow.hasPasscode ? passcode.trim() : undefined,
          memberToken,
          attributionSource,
          redirectUrl,
        },
      });

      const created = await unwrapApi<CreateContributionResponseDto>(raw);

      savePendingContribution({
        reference: created.reference,
        receiptCode: created.receiptCode,
        slug: flow.slug,
        amountKobo: created.pricing.flowAmountMinor,
        currency: flowCurrency,
        initiatedAt: new Date().toISOString(),
      });

      // Backend already initialized this transaction at /merchant/api/v1/charges/initialize
      // and returned a fresh Kora checkoutUrl. Always navigate to created.checkoutUrl
      // rather than calling Korapay.initialize() again with the same reference (which
      // causes Kora Checkout Standard /core_arc/api/m/charges to reject with 400).
      if (created.checkoutUrl) {
        window.location.assign(created.checkoutUrl);
        return;
      }

      const loaded = await loadKoraCheckoutScript();
      const openedModal =
        loaded &&
        openKoraCheckoutModal(created.publicConfig, {
          onSuccess: () => {
            onOpenChange(false);
            onStartProcessing({
              reference: created.reference,
              receiptCode: created.receiptCode,
              amountKobo: created.pricing.flowAmountMinor,
              currency: flowCurrency,
            });
          },
          onPending: () => {
            onOpenChange(false);
            onStartProcessing({
              reference: created.reference,
              receiptCode: created.receiptCode,
              amountKobo: created.pricing.flowAmountMinor,
              currency: flowCurrency,
            });
          },
          onFailed: () => {
            setError('Payment was declined or cancelled. You can retry cleanly below.');
          },
          onClose: () => {
            // Leave pending ref in localStorage so reload recovery / check status works seamlessly.
          },
        });

      if (!openedModal) {
        setError('Could not launch Kora checkout right now. Please try again.');
      }
    } catch (err) {
      setError(extractApiError(err, 'Could not initialize Kora checkout right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const quickAmounts =
    flow.suggestedAmounts?.length > 0
      ? flow.suggestedAmounts
      : [200_000, 500_000, 1_000_000, 2_500_000];

  const footer = (
    <div className="space-y-2.5">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <Button
        type="submit"
        form="riveflow-contribute-form"
        variant="primary"
        size="lg"
        className="w-full"
        disabled={submitting || safeMinor <= 0n}
      >
        <ShieldCheck className="h-4 w-4" />
        {submitting
          ? 'Connecting to Kora Checkout…'
          : `Pay ${
              quote && paymentCurrency !== flowCurrency
                ? formatMoneyText(quote.chargeAmountSourceMinor, paymentCurrency)
                : formatMoneyText(
                    quote?.contributorPaysMinor ?? localPreview.contributorPaysMinor,
                    flowCurrency,
                  )
            }`}
      </Button>
    </div>
  );

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Contribute to ${flow.title}`}
      description="No account needed. Powered by Kora Checkout."
      footer={footer}
      snapPoints={[0.7, 0.92]}
    >
      <form id="riveflow-contribute-form" onSubmit={handleSubmit} className="space-y-5">
        {supportedCurrencies.length > 1 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-600 uppercase">
                Pay in your currency
              </span>
              {paymentCurrency !== flowCurrency && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-river-700">
                  <Globe className="h-3.5 w-3.5" />
                  Kora DCC to {flowCurrency}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {supportedCurrencies.map((cur) => {
                const active = cur === paymentCurrency;
                return (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setPaymentCurrency(cur)}
                    className={cn(
                      'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors cursor-pointer',
                      active
                        ? 'border-river-700 bg-river-700 text-white'
                        : 'border-line bg-surface text-ink-950 hover:bg-surface-2',
                    )}
                  >
                    <span>{CURRENCIES[cur].symbol}</span>
                    <span>{cur}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <AmountInput
          label={`Contribution amount (${flowCurrency} goal)`}
          valueMinor={amountMinor}
          onChangeMinor={setAmountMinor}
          currency={flowCurrency}
          quickAmountsMinor={quickAmounts}
          hint={`Minimum ${formatMoneyText(minMinor, flowCurrency)}`}
        />

        {/* Transparent Fee & FX Breakdown */}
        <div className="space-y-2 rounded-2xl border border-line bg-surface-2 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-ink-600">Toward Flow goal</span>
            <span className="font-semibold text-ink-950 tabular-nums">
              <MoneyAmount
                minor={quote?.flowAmountMinor ?? localPreview.flowAmountMinor}
                currency={flowCurrency}
              />
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ink-600">
              Fees ({flow.feePayer === 'CONTRIBUTOR' ? 'covered by you' : 'deducted from Flow'})
            </span>
            <span className="font-medium text-ink-950 tabular-nums">
              <MoneyAmount
                minor={quote?.totalFeeMinor ?? localPreview.totalFeeMinor}
                currency={flowCurrency}
              />
            </span>
          </div>
          {paymentCurrency !== flowCurrency && quote && (
            <div className="flex items-center justify-between border-t border-line pt-2 text-river-700">
              <span>
                Est. {paymentCurrency} total (1 {flowCurrency} ≈ {quote.fxRate} {paymentCurrency})
                {quote.fxIsIndicative ? ' · Indicative' : ''}
              </span>
              <span className="font-semibold tabular-nums">
                <MoneyAmount minor={quote.chargeAmountSourceMinor} currency={paymentCurrency} />
              </span>
            </div>
          )}
          {quoting && (
            <p className="text-[11px] text-ink-400">Refreshing live fee & FX quote…</p>
          )}
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Your name" required>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Tunde Adeyemi"
              maxLength={80}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 placeholder:text-ink-400 focus:border-river-500 focus:outline-none"
            />
          </Field>

          <Field label="Email for receipt" required>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={120}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 placeholder:text-ink-400 focus:border-river-500 focus:outline-none"
            />
          </Field>
        </div>

        {flow.hasPasscode && (
          <Field label="Flow passcode" required hint="Ask the organiser for this Flow's access code.">
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter passcode"
                className="min-h-12 w-full rounded-[12px] border border-line bg-surface pr-3.5 pl-10 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
              />
            </div>
          </Field>
        )}

        {/* Privacy Radio Cards */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-ink-950">How your name appears</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-river-100 px-2.5 py-0.5 text-[11px] font-medium text-river-700">
              {amountHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {previewPublicLabel}
            </span>
          </div>

          <div className="space-y-2">
            {PRIVACY_OPTIONS.map((opt) => {
              const selected = identityMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setIdentityMode(opt.mode)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors cursor-pointer',
                    selected
                      ? 'border-river-700 bg-river-100/50'
                      : 'border-line bg-surface hover:bg-surface-2',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                      selected ? 'border-river-700 bg-river-700' : 'border-ink-400',
                    )}
                  >
                    {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink-950">{opt.title}</p>
                    <p className="text-xs text-ink-600">{opt.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <Switch
              checked={amountHidden}
              onCheckedChange={setAmountHidden}
              label="Hide my amount on the public feed"
              description="Your total still counts toward the vessel goal."
            />
          </div>
        </div>

        {flow.showMessages && (
          <Field label="Short note (optional)" hint={`${message.length}/140`}>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={140}
              rows={2}
              placeholder="Write a warm note for the group…"
              className="w-full rounded-[12px] border border-line bg-surface p-3 text-sm text-ink-950 placeholder:text-ink-400 focus:border-river-500 focus:outline-none"
            />
          </Field>
        )}

        <p className="flex items-center gap-1.5 text-[11px] text-ink-400">
          <Sparkles className="h-3.5 w-3.5 text-river-700" />
          Protected by verified Kora webhook reconciliation. Duplicate charges are blocked automatically.
        </p>
      </form>
    </ResponsiveSheet>
  );
}
