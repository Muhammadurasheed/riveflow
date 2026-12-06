'use client';

import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Globe2,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FlowVessel } from '@/components/riveflow/flow-vessel';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { ReceiptCard } from '@/components/riveflow/receipt-card';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { RiveWordmark } from '@/components/riveflow/rive-brand';
import { Button } from '@/components/ui/button';
import { MoneyAmount } from '@/components/ui/money-amount';
import { StatusPill } from '@/components/ui/status-pill';
import { RIVEFLOW_IMAGES } from '@/lib/images';

const FAQS = [
  {
    q: 'Do contributors need to create an account or download an app?',
    a: 'No. Anyone who taps your WhatsApp link or scans your QR pays in under a minute using bank transfer, card, Pay with Bank, or supported mobile money via Kora—zero signup required.',
  },
  {
    q: 'Can relatives abroad pay in USD, GHS, or KES while I receive Naira?',
    a: 'Yes. Using Kora Dynamic Currency Conversion, contributors in supported countries can pay in their local currency while the Flow settles cleanly in your chosen target currency.',
  },
  {
    q: 'Is RiveFlow a public crowdfunding site?',
    a: 'No. There is no discovery feed, campaign search, or public leaderboard. Every Flow is private to the people you share the link or QR with.',
  },
  {
    q: 'How do contributors know the money reaches the right destination?',
    a: 'Every payout destination is name-resolved through Kora before release and displayed (with masked account digits) on the public Flow page, alongside an immutable ledger and QR-verifiable receipts.',
  },
];

export function LandingShowcase() {
  const [demoRaised, setDemoRaised] = useState<bigint>(0n);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [payeeSheetOpen, setPayeeSheetOpen] = useState(false);
  const [showStickyMobileCta, setShowStickyMobileCta] = useState(false);

  // Looping demo vessel (0 -> 68% every 8s per Blueprint §4 S1)
  useEffect(() => {
    const startTimer = window.setTimeout(() => setDemoRaised(34_000_000n), 600);
    const interval = window.setInterval(() => {
      setDemoRaised((prev) => (prev === 0n ? 34_000_000n : 0n));
    }, 8000);
    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setShowStickyMobileCta(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const heroImg = RIVEFLOW_IMAGES.i1HeroDesktop;
  const stageImg = RIVEFLOW_IMAGES.k1FintechStage1;
  const receiptBg = RIVEFLOW_IMAGES.i3ReceiptBackdrop;

  return (
    <div className="min-h-screen bg-paper text-ink-950">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <RiveWordmark />

          <nav aria-label="Primary navigation" className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/fees"
              className="hidden min-h-12 items-center px-3 text-sm font-medium text-ink-600 hover:text-ink-950 sm:inline-flex"
            >
              Fees
            </Link>
            <Link
              href="/design"
              className="hidden min-h-12 items-center px-3 text-sm font-medium text-ink-600 hover:text-ink-950 md:inline-flex"
            >
              Design System
            </Link>
            <Link
              href="/auth"
              className="inline-flex min-h-12 items-center px-3 text-sm font-medium text-ink-950 hover:text-river-700"
            >
              Sign in
            </Link>
            <Link
              href="/auth"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-river-700 px-4 text-sm font-semibold text-white dark:text-[#071317] shadow-[var(--shadow-1)] hover:opacity-92 sm:px-5"
            >
              Start a Flow
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] space-y-20 px-4 pt-8 pb-24 sm:px-6 md:pt-14">
        {/* HERO SECTION */}
        <section className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <StatusPill tone="river" label="Built on Kora payment rails" />

            <h1 className="font-display text-[40px] leading-[44px] font-semibold tracking-[-0.02em] text-ink-950 sm:text-[54px] sm:leading-[58px]">
              Collect together. Prove everything.
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-ink-600 sm:text-lg">
              Create a dedicated payment pot in minutes—not a WhatsApp screenshot spreadsheet.
              Friends and family pay in seconds, the payee is verified upfront, and every naira is
              accounted for.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/auth"
                className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full bg-river-700 px-7 text-base font-semibold text-white dark:text-[#071317] shadow-[var(--shadow-2)] hover:opacity-92"
              >
                <span>Start a Flow</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="#demo-vessel"
                className="inline-flex min-h-13 items-center justify-center rounded-full border border-line bg-surface px-6 text-base font-semibold text-ink-950 shadow-[var(--shadow-1)] hover:bg-surface-2"
              >
                See a live example
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-ink-600">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-success" />
                No contributor signup
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-river-700" />
                Kora-resolved payee names
              </span>
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="h-4 w-4 text-river-700" />
                Verifiable QR receipts
              </span>
            </div>
          </div>

          {/* Kora-style Spatial Hero Stage + Live Floating Vessel */}
          <div id="demo-vessel" className="relative lg:col-span-6">
            <div className="relative overflow-hidden rounded-[28px] border border-line bg-surface shadow-[var(--shadow-3)]">
              <Image
                src={heroImg.src}
                alt={heroImg.alt}
                width={heroImg.width}
                height={heroImg.height}
                priority
                placeholder="blur"
                blurDataURL={heroImg.blurDataURL}
                sizes="(max-width: 1024px) 100vw, 560px"
                className="aspect-[16/10] w-full object-cover dark:brightness-[0.92]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/35 via-transparent to-transparent"
              />
            </div>

            {/* Floating Kora-style Payment Notification Pill */}
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:mt-0">
              <div className="rounded-[24px] border border-line bg-surface/95 p-4 shadow-[var(--shadow-3)] backdrop-blur-md lg:absolute lg:-bottom-10 lg:-left-6 lg:w-64">
                <FlowVessel
                  raisedMinor={demoRaised}
                  targetMinor={50_000_000n}
                  currency="NGN"
                  variant="pill"
                  labelSuffix="Demo Pool · 68% filled"
                />
              </div>

              <div className="rounded-2xl border border-line bg-ink-950 p-4 text-paper shadow-[var(--shadow-3)] lg:absolute lg:top-5 lg:-right-4 lg:w-64">
                <div className="flex items-center justify-between text-[11px] opacity-75">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Sparkles className="h-3.5 w-3.5 text-sun" />
                    Kora · Verified
                  </span>
                  <span>Just now</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold">
                  Payment received · <MoneyAmount minor={2_000_000n} currency="NGN" />
                </p>
                <p className="mt-0.5 text-xs opacity-80">
                  Paid via Bank Transfer · Receipt QR issued
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* CROSS-BORDER / MULTI-CURRENCY SHOWCASE (K1) */}
        <section className="grid items-center gap-8 rounded-[28px] border border-line bg-surface p-6 shadow-[var(--shadow-2)] sm:p-10 lg:mt-16 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <StatusPill tone="river" label="Cross-border ready" />
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">
              Family in the US, Ghana, or Kenya? Everyone chips in effortlessly.
            </h2>
            <p className="text-sm leading-relaxed text-ink-600 sm:text-base">
              Share one Flow link on WhatsApp. Contributors pay in their supported local currency via
              Kora Dynamic Currency Conversion while your Flow accounts for everything cleanly in
              Naira.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {['NGN Bank & Card', 'USD Card', 'GHS MoMo', 'KES M-Pesa'].map((rail) => (
                <span
                  key={rail}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink-950"
                >
                  <Globe2 className="h-3.5 w-3.5 text-river-700" />
                  {rail}
                </span>
              ))}
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[22px] border border-line bg-paper lg:col-span-6">
            <Image
              src={stageImg.src}
              alt={stageImg.alt}
              width={stageImg.width}
              height={stageImg.height}
              placeholder="blur"
              blurDataURL={stageImg.blurDataURL}
              sizes="(max-width: 1024px) 100vw, 520px"
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="absolute right-4 bottom-4 left-4 rounded-2xl border border-line bg-surface/92 p-4 backdrop-blur-md shadow-[var(--shadow-2)]">
              <div className="flex items-center justify-between text-xs text-ink-600">
                <span>Settlement target</span>
                <span className="font-semibold text-success">Live FX locked at checkout</span>
              </div>
              <p className="mt-1 text-base font-bold text-ink-950 tabular-nums">
                USD · GHS · KES → <span className="text-river-700">NGN Flow Balance</span>
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 1 — THREE WAYS PEOPLE PAY TOGETHER */}
        <section className="space-y-6">
          <div className="max-w-xl space-y-2">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">
              Three ways people pay together
            </h2>
            <p className="text-sm text-ink-600 sm:text-base">
              Whether everyone owes a fixed share or you are pooling together for one milestone.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                title: 'Split',
                desc: 'Known roster with equal or custom shares—rent, class dues, aso-ebi, group trips. Everyone tracks what is cleared.',
                img: RIVEFLOW_IMAGES.i2aSplit,
                soon: false,
              },
              {
                title: 'Pool',
                desc: 'Open contributions by link—hospital bills, family events, community projects, emergencies. Optional expected-guest list.',
                img: RIVEFLOW_IMAGES.i2bPool,
                soon: false,
              },
              {
                title: 'Rotation (Ajo / Esusu)',
                desc: 'Scheduled rotating contributions on the exact same verifiable ledger.',
                img: RIVEFLOW_IMAGES.i2cRotation,
                soon: true,
              },
            ].map((item) => (
              <article
                key={item.title}
                className={`rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)] ${
                  item.soon ? 'opacity-75' : ''
                }`}
              >
                <div className="mx-auto mb-5 h-36 w-36 overflow-hidden rounded-2xl bg-paper">
                  <Image
                    src={item.img.src}
                    alt={item.img.alt}
                    width={item.img.width}
                    height={item.img.height}
                    placeholder="blur"
                    blurDataURL={item.img.blurDataURL}
                    sizes="144px"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold text-ink-950">{item.title}</h3>
                  {item.soon && <StatusPill tone="muted" label="Soon" />}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{item.desc}</p>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 2 — HOW IT WORKS (SCROLL-SNAP ON MOBILE) */}
        <section className="space-y-6">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">
            How it works in three steps
          </h2>

          <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:overflow-visible">
            {[
              {
                step: '01',
                title: 'Create in under 4 minutes',
                body: 'Pick Split or Pool, set flexible deadlines, and verify the bank account receiving the funds.',
                img: RIVEFLOW_IMAGES.i4aHowCreate,
              },
              {
                step: '02',
                title: 'Share by WhatsApp or QR',
                body: 'Send your private link or downloadable flyer. Contributors pay without creating an account.',
                img: RIVEFLOW_IMAGES.i4bHowShare,
              },
              {
                step: '03',
                title: 'Track & release with proof',
                body: 'Watch the vessel rise live, issue verifiable QR receipts, and disburse with payout statements.',
                img: RIVEFLOW_IMAGES.i4cHowTrack,
              },
            ].map((card) => (
              <div
                key={card.step}
                className="w-[82%] shrink-0 snap-start rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)] md:w-auto"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-river-700 tabular-nums">
                    STEP {card.step}
                  </span>
                </div>
                <div className="my-4 h-28 w-28 overflow-hidden rounded-2xl bg-paper">
                  <Image
                    src={card.img.src}
                    alt={card.img.alt}
                    width={card.img.width}
                    height={card.img.height}
                    placeholder="blur"
                    blurDataURL={card.img.blurDataURL}
                    sizes="112px"
                    className="h-full w-full object-contain"
                  />
                </div>
                <h3 className="text-base font-semibold text-ink-950">{card.title}</h3>
                <p className="mt-1.5 text-sm text-ink-600">{card.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 3 — NOT ANOTHER CROWDFUNDING SITE */}
        <section className="rounded-[28px] border border-line bg-surface p-6 shadow-[var(--shadow-1)] sm:p-10">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">
              Not another crowdfunding marketplace
            </h2>
            <p className="mt-2 text-sm text-ink-600 sm:text-base">
              Built for accountability among people who already know each other.
            </p>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface-2 p-5">
              <p className="text-xs font-semibold text-ink-600 uppercase">
                Usual group transfers & crowdfunding
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-ink-600">
                <li>• Personal bank account with unverified destination</li>
                <li>• Blurred WhatsApp screenshots to prove you paid</li>
                <li>• Public search feeds & donor rankings</li>
                <li>• Zero record of what was paid out or why</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-river-500/35 bg-river-100/55 p-5">
              <p className="text-xs font-semibold text-river-700 uppercase">The RiveFlow way</p>
              <ul className="mt-3 space-y-2.5 text-sm font-medium text-ink-950">
                <li className="flex items-center gap-2">
                  <Lock className="h-4 w-4 shrink-0 text-river-700" />
                  Link-only & QR-only (`noindex`, never listed publicly)
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-river-700" />
                  Kora-resolved payee name shown before anyone contributes
                </li>
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4 shrink-0 text-river-700" />
                  Contributor-controlled privacy (“strictest choice wins”)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  Immutable ledger, cash transparency & QR receipt verification
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* SECTION 4 — TRUST & RECEIPT SHOWCASE */}
        <section className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <StatusPill tone="success" label="Bank-grade proof" />
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">
              Every contribution gets a QR receipt anyone can verify.
            </h2>
            <p className="text-sm leading-relaxed text-ink-600 sm:text-base">
              Even when a contributor chooses to stay anonymous, their receipt QR proves the payment
              is genuine without exposing personal details.
            </p>
            <div className="pt-2">
              <PayeeCard
                resolvedName="Lagos University Teaching Hospital"
                bankName="Zenith Bank"
                accountMasked="••••4821"
                onExplain={() => setPayeeSheetOpen(true)}
              />
            </div>
          </div>

          <div className="relative rounded-[28px] border border-line bg-surface p-4 shadow-[var(--shadow-2)] sm:p-6 lg:col-span-7">
            <div className="overflow-hidden rounded-2xl">
              <Image
                src={receiptBg.src}
                alt={receiptBg.alt}
                width={receiptBg.width}
                height={receiptBg.height}
                placeholder="blur"
                blurDataURL={receiptBg.blurDataURL}
                sizes="(max-width: 1024px) 100vw, 600px"
                className="h-44 w-full object-cover"
              />
            </div>
            <div className="-mt-14 px-2 sm:px-4">
              <ReceiptCard
                receiptCode="RF-RC-4910B"
                reference="RF-2026-88120"
                flowTitle="End-of-Year Family Reunion"
                amountMinor={5_000_000n}
                paidAtLabel="5 Dec 2026"
                contributorLabel="Amina O."
                verifyUrl="https://riveflow.live/verify/RF-RC-4910B"
              />
            </div>
          </div>
        </section>

        {/* SECTION 5 — FEES BAND */}
        <section className="flex flex-col items-start justify-between gap-6 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)] sm:flex-row sm:items-center sm:p-8">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-semibold text-ink-950">
              Clear fees, shown line by line
            </h2>
            <p className="text-sm text-ink-600">
              See exact Kora processing fees, RiveFlow platform fees, and cross-border estimates
              before creating a Flow.
            </p>
          </div>
          <Link
            href="/fees"
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border border-line bg-surface-2 px-5 text-sm font-semibold text-ink-950 hover:bg-river-100"
          >
            Open fee calculator
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        {/* SECTION 6 — FAQ ACCORDION */}
        <section className="mx-auto max-w-3xl space-y-4">
          <h2 className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
            Common questions
          </h2>
          <div className="divide-y divide-line rounded-[24px] border border-line bg-surface px-5 shadow-[var(--shadow-1)]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-14 w-full items-center justify-between gap-4 py-4 text-left text-sm font-semibold text-ink-950 sm:text-base cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-ink-600 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-4 text-sm leading-relaxed text-ink-600">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* CLOSING CTA */}
        <section className="rounded-[28px] bg-river-700 px-6 py-12 text-center text-white dark:text-[#071317] shadow-[var(--shadow-3)]">
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            One request. Many hands. Every naira accounted for.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm opacity-90 sm:text-base">
            Launch your first Split or Pool in under four minutes.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/auth"
              className="inline-flex min-h-13 items-center gap-2 rounded-full bg-paper px-7 text-base font-semibold text-ink-950 shadow-[var(--shadow-2)] hover:opacity-95"
            >
              Start a Flow
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      {/* FOOTER (Rive Ltd details ready for Kora compliance review) */}
      <footer className="border-t border-line bg-surface py-10">
        <div className="mx-auto flex max-w-[1120px] flex-col justify-between gap-6 px-4 text-sm text-ink-600 sm:flex-row sm:items-center sm:px-6">
          <div>
            <RiveWordmark />
            <p className="mt-2 text-xs text-ink-600">
              RiveFlow is operated by Rive Ltd · Lagos, Nigeria ·{' '}
              <a
                href="mailto:rasheed@riveflow.live"
                className="font-medium text-river-700 hover:underline"
              >
                rasheed@riveflow.live
              </a>
            </p>
          </div>
          <div className="flex flex-wrap gap-5 text-xs font-medium">
            <Link href="/fees" className="hover:text-ink-950">
              Fees
            </Link>
            <Link href="/terms" className="hover:text-ink-950">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-ink-950">
              Privacy
            </Link>
            <Link href="/api-status" className="hover:text-ink-950">
              System Status
            </Link>
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Bottom CTA */}
      {showStickyMobileCta && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden">
          <Link
            href="/auth"
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-river-700 text-sm font-semibold text-white dark:text-[#071317] shadow-[var(--shadow-2)]"
          >
            Start a Flow
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <ResponsiveSheet
        open={payeeSheetOpen}
        onOpenChange={setPayeeSheetOpen}
        title="How RiveFlow verifies payees"
        description="Powered by Kora’s live bank account resolution API."
        footer={
          <Button className="w-full" onClick={() => setPayeeSheetOpen(false)}>
            Close
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-ink-600">
          Before a Flow can disburse funds, the organiser enters the destination bank account and
          RiveFlow resolves the registered legal account name directly via Kora. Contributors see
          that verified name and masked account digits before sending money.
        </p>
      </ResponsiveSheet>
    </div>
  );
}
