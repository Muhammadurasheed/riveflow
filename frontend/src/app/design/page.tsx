'use client';

import { Moon, Play, RotateCcw, Sun } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useTheme } from '@/components/theme-provider';
import { ContributorRow } from '@/components/riveflow/contributor-row';
import { CopyField } from '@/components/riveflow/copy-field';
import { FileDropzone } from '@/components/riveflow/file-dropzone';
import { FlowVessel } from '@/components/riveflow/flow-vessel';
import { LedgerRow } from '@/components/riveflow/ledger-row';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { QRBlock } from '@/components/riveflow/qr-block';
import { ReceiptCard } from '@/components/riveflow/receipt-card';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { RiveWordmark } from '@/components/riveflow/rive-brand';
import { ShareButton } from '@/components/riveflow/share-button';
import { AmountInput } from '@/components/ui/amount-input';
import { AvatarInitials } from '@/components/ui/avatar-initials';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';
import { Field, SelectField } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { StatusPill } from '@/components/ui/status-pill';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import type { SupportedCurrency } from '@/lib/money';

export default function DesignGalleryPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [raisedKobo, setRaisedKobo] = useState<bigint>(34_000_000n); // ₦340,000
  const targetKobo = 50_000_000n; // ₦500,000
  const [forceReduced, setForceReduced] = useState(false);
  const [showSkeletons, setShowSkeletons] = useState(false);

  const [inputMinor, setInputMinor] = useState('2500000');
  const [inputCurrency, setInputCurrency] = useState<SupportedCurrency>('NGN');
  const [segment, setSegment] = useState<'POOL' | 'SPLIT'>('POOL');
  const [anonSwitch, setAnonSwitch] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sampleFile, setSampleFile] = useState<string | null>(null);

  const simulatePayment = () => {
    setRaisedKobo((prev) => (prev >= targetKobo ? targetKobo : prev + 2_000_000n));
  };

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <RiveWordmark />
            <span className="rounded-full bg-river-100 px-2.5 py-0.5 text-xs font-semibold text-river-700">
              /design gallery
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={simulatePayment}
            >
              <Play className="h-4 w-4" />
              Simulate +₦20k
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setRaisedKobo(34_000_000n)}
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle dark mode"
            >
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {resolvedTheme === 'dark' ? 'Light' : 'Dark'}
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-12 items-center px-3 text-sm font-medium text-river-700 hover:underline"
            >
              Landing
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] space-y-12 px-4 py-8 sm:px-6">
        {/* Toggles Bar */}
        <section className="grid gap-4 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)] sm:grid-cols-2">
          <Switch
            label="Force Reduced Motion / Data-Saver"
            description="Switches FlowVessel from sine-wave water to plain accessible progress bar."
            checked={forceReduced}
            onCheckedChange={setForceReduced}
          />
          <Switch
            label="Slow-Network Skeleton Preview"
            description="Preview loading shimmer placeholders for low-bandwidth Android devices."
            checked={showSkeletons}
            onCheckedChange={setShowSkeletons}
          />
        </section>

        {/* Signature FlowVessel */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-ink-950">
            1. Signature FlowVessel & Typography (`₦` in Inter + Fraunces)
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
              <p className="mb-4 text-xs font-semibold text-ink-600 uppercase">
                Pool Variant (`pill`)
              </p>
              <FlowVessel
                raisedMinor={raisedKobo}
                targetMinor={targetKobo}
                currency="NGN"
                variant="pill"
                forceReducedMotion={forceReduced}
                labelSuffix="47 contributors · 12 days left"
              />
            </div>

            <div className="flex flex-col items-center justify-between rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
              <p className="self-start text-xs font-semibold text-ink-600 uppercase">
                Split Member Variant (`circle`)
              </p>
              <FlowVessel
                raisedMinor={raisedKobo / 5n}
                targetMinor={10_000_000n}
                currency="NGN"
                variant="circle"
                forceReducedMotion={forceReduced}
                labelSuffix="Chinedu’s share"
              />
              <div className="mt-4 w-full space-y-1 rounded-xl bg-surface-2 p-3 text-xs text-ink-600">
                <p className="font-semibold text-ink-950">Inter ₦ Glyph Weight Check:</p>
                <p className="flex flex-wrap gap-3 tabular-nums">
                  <span className="font-normal">400: ₦125,000</span>
                  <span className="font-medium">500: ₦125,000</span>
                  <span className="font-semibold">600: ₦125,000</span>
                  <span className="font-bold">700: ₦125,000</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Controls & Inputs */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-ink-950">
            2. Controls, AmountInput & Overlays
          </h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
              <AmountInput
                label="AmountInput (Multi-currency + Quick Chips)"
                valueMinor={inputMinor}
                onChangeMinor={setInputMinor}
                currency={inputCurrency}
                onCurrencyChange={setInputCurrency}
                availableCurrencies={['NGN', 'USD', 'GHS', 'KES']}
                hint="Stored internally as integer minor units (BigInt string)."
              />
              <Field label="Flow Title" placeholder="End-of-year family dinner" />
              <SelectField label="Category" defaultValue="FAMILY">
                <option value="FAMILY">Family</option>
                <option value="SCHOOL">School fees</option>
                <option value="MEDICAL">Medical</option>
              </SelectField>
            </div>

            <div className="space-y-5 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
              <div className="flex flex-wrap gap-2">
                <Button variant="primary">Primary CTA</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">Danger</Button>
                <Button loading>Processing</Button>
              </div>

              <SegmentedControl
                ariaLabel="Flow archetype"
                value={segment}
                onChange={setSegment}
                options={[
                  { value: 'POOL', label: 'Pool' },
                  { value: 'SPLIT', label: 'Split' },
                ]}
              />

              <Switch
                label="Hide my name from the public ledger"
                description="Most private choice wins across every view."
                checked={anonSwitch}
                onCheckedChange={setAnonSwitch}
              />

              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setSheetOpen(true)}>
                  Open ResponsiveSheet
                </Button>
                <Button variant="danger" onClick={() => setDialogOpen(true)}>
                  Open ConfirmDialog
                </Button>
                <Button variant="ghost" onClick={() => showToast('Link copied to clipboard')}>
                  Show Toast
                </Button>
              </div>

              <FileDropzone
                label="Proof / Invoice Upload"
                selectedFileName={sampleFile}
                onFileSelected={(file) => setSampleFile(file.name)}
              />
            </div>
          </div>
        </section>

        {/* Trust, Ledger, Receipt & QR */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-ink-950">
            3. Trust Cards, Ledger Rows & Verifiable Receipts
          </h2>
          {showSkeletons ? (
            <div className="grid gap-4 md:grid-cols-2">
              <FlowCardSkeleton />
              <FlowCardSkeleton />
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <PayeeCard
                  resolvedName="Lagos University Teaching Hospital"
                  bankName="Zenith Bank"
                  accountMasked="••••4821"
                  onExplain={() => setSheetOpen(true)}
                />

                <div className="flex flex-wrap gap-2">
                  <StatusPill tone="success" label="Cleared" />
                  <StatusPill tone="warning" label="Pledged" />
                  <StatusPill tone="river" label="Name verified" />
                  <StatusPill tone="danger" label="Failed" iconOverride="alert" />
                  <StatusPill tone="muted" label="Paused" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <StatCard
                    label="Verified via Kora"
                    value={<MoneyAmount minor={82_000_000n} currency="NGN" />}
                    sublabel="34 contributions"
                  />
                  <StatCard
                    label="Recorded Cash"
                    value={<MoneyAmount minor={18_000_000n} currency="NGN" />}
                    sublabel="Logged by organiser"
                  />
                </div>

                <ContributorRow
                  displayName="Amina O."
                  amountMinor={2_500_000n}
                  timeAgo="2 mins ago"
                  message="Wishing Uncle speedy recovery!"
                  badge="USD → NGN"
                />
                <LedgerRow
                  type="CREDIT"
                  kind="CASH_RECORDED"
                  title="Cash handed at meeting"
                  subtitle="Recorded by Funke A. · Today"
                  amountMinor={1_500_000n}
                  balanceAfterMinor={34_000_000n}
                />
              </div>

              <div className="space-y-4">
                <ReceiptCard
                  receiptCode="RF-RC-8821A"
                  reference="RF-2026-00912"
                  flowTitle="Mrs. Adeyinka Medical Support"
                  amountMinor={2_000_000n}
                  paidAtLabel="5 Dec 2026, 10:15 PM"
                  contributorLabel="Anonymous"
                  verifyUrl="https://riveflow.live/verify/RF-RC-8821A"
                />

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-line bg-surface p-4">
                  <div className="flex items-center gap-3">
                    <AvatarInitials name="Rasheed Yekini" />
                    <AvatarInitials name="Anonymous" anonymous />
                  </div>
                  <div className="flex flex-1 flex-col gap-2">
                    <CopyField value="https://riveflow.live/f/end-of-year-9a4b" />
                    <ShareButton
                      title="RiveFlow Demo"
                      text="Contribute to our shared Flow"
                      url="https://riveflow.live/f/end-of-year-9a4b"
                    />
                  </div>
                </div>

                <div className="flex justify-center rounded-[20px] border border-line bg-surface p-5">
                  <QRBlock value="https://riveflow.live/f/end-of-year-9a4b?s=qr" />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Empty & Error States */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-ink-950">
            4. Empty & System States
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            <EmptyState
              imageKey="e1EmptyFlows"
              title="No Flows yet"
              description="Your first Flow takes about four minutes."
              actionLabel="Start a Flow"
              onAction={() => showToast('Create wizard opens in Phase 2B')}
            />
            <EmptyState
              imageKey="e6Offline"
              title="You appear offline"
              description="Check your connection. Saved drafts and balances remain intact."
            />
            <ErrorBoundaryView onRetry={() => showToast('Retried cleanly')} />
          </div>
        </section>
      </main>

      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="How RiveFlow verifies payees"
        description="Before any Flow can withdraw, we verify the bank account name directly with Kora."
        footer={
          <Button className="w-full" onClick={() => setSheetOpen(false)}>
            Got it
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-ink-600">
          Contributors always see the resolved institution or individual name alongside a masked
          account number before sending a single kobo. That means hospital bills go directly to
          the hospital, never an unverified personal account.
        </p>
      </ResponsiveSheet>

      <ConfirmDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Close this Flow?"
        description="Closing stops new contributions permanently. Remaining funds stay safe until paid out to the verified payee."
        confirmLabel="Close Flow"
        onConfirm={() => {
          setDialogOpen(false);
          showToast('Confirmed (gallery demo)');
        }}
      />
    </div>
  );
}
