'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PublicLayout } from '@/components/layouts/public-layout';
import { AmountInput } from '@/components/ui/amount-input';
import { MoneyAmount } from '@/components/ui/money-amount';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { CURRENCIES, calculateFeePreview, type SupportedCurrency } from '@/lib/money';

export default function FeesPage() {
  const [amountMinor, setAmountMinor] = useState('1000000'); // ₦10,000 default
  const [currency, setCurrency] = useState<SupportedCurrency>('NGN');
  const [whoPays, setWhoPays] = useState<'CONTRIBUTOR' | 'ORGANISER'>('CONTRIBUTOR');

  const safeMinor = BigInt(amountMinor || '0');
  const preview = calculateFeePreview(safeMinor, currency, whoPays);

  const indicativeNgnMinor =
    currency === 'NGN'
      ? preview.flowAmountMinor
      : BigInt(Math.round(Number(preview.flowAmountMinor) * CURRENCIES[currency].indicativeNgnPerUnit));

  return (
    <PublicLayout
      rightSlot={
        <Link
          href="/"
          className="inline-flex min-h-12 items-center px-3 text-sm font-medium text-ink-600 hover:text-ink-950"
        >
          Home
        </Link>
      }
    >
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
            Transparent Pricing
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink-950">
            Every fee, shown before anyone pays.
          </h1>
          <p className="mt-2 text-sm text-ink-600">
            No hidden markups. Organisers choose per Flow whether the contributor covers fees or
            fees come out of the collected total.
          </p>
        </div>

        <section className="space-y-5 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-2)] sm:p-6">
          <AmountInput
            label="Contribution amount"
            valueMinor={amountMinor}
            onChangeMinor={setAmountMinor}
            currency={currency}
            onCurrencyChange={setCurrency}
            availableCurrencies={['NGN', 'USD', 'GHS', 'KES', 'GBP', 'EUR']}
            quickAmountsMinor={
              currency === 'NGN'
                ? [500000, 1000000, 2500000, 5000000]
                : [2000, 5000, 10000, 25000]
            }
          />

          <div className="space-y-2">
            <p className="text-sm font-medium text-ink-950">Who bears processing fees?</p>
            <SegmentedControl
              ariaLabel="Who pays fees"
              value={whoPays}
              onChange={setWhoPays}
              options={[
                { value: 'CONTRIBUTOR', label: 'Contributor covers' },
                { value: 'ORGANISER', label: 'Deducted from Flow' },
              ]}
            />
          </div>

          <dl className="divide-y divide-line rounded-2xl border border-line bg-surface-2 px-4 text-sm">
            <div className="flex items-center justify-between py-3">
              <dt className="text-ink-600">Contribution to Flow</dt>
              <dd className="font-semibold text-ink-950">
                <MoneyAmount minor={preview.flowAmountMinor} currency={currency} />
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-ink-600">Kora processing fee (1.5% est.)</dt>
              <dd className="font-medium text-ink-950">
                <MoneyAmount minor={preview.koraFeeMinor} currency={currency} />
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-ink-600">RiveFlow platform fee (1.5% est.)</dt>
              <dd className="font-medium text-ink-950">
                <MoneyAmount minor={preview.riveFeeMinor} currency={currency} />
              </dd>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <dt className="font-semibold text-ink-950">Contributor pays</dt>
              <dd className="text-base font-bold text-ink-950">
                <MoneyAmount minor={preview.contributorPaysMinor} currency={currency} />
              </dd>
            </div>
            <div className="flex items-center justify-between py-3.5">
              <dt className="font-semibold text-river-700">Organiser receives in Flow</dt>
              <dd className="text-base font-bold text-success">
                <MoneyAmount minor={preview.organiserReceivesMinor} currency={currency} />
              </dd>
            </div>
          </dl>

          {currency !== 'NGN' && (
            <div className="rounded-xl border border-river-500/25 bg-river-100/60 p-3.5 text-xs text-ink-950">
              <p className="font-semibold text-river-700">
                Cross-border Dynamic Currency Conversion (Kora DCC)
              </p>
              <p className="mt-1 text-ink-600 tabular-nums">
                Paying in {currency} settles smoothly into an NGN Flow at Kora’s live checkout FX
                rate (~<MoneyAmount minor={indicativeNgnMinor} currency="NGN" /> indicative). Exact
                locked rate is displayed before payment confirmation.
              </p>
            </div>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
