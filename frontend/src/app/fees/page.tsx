"use client";

import { FormEvent, useState } from "react";
import { ArrowLeft, Info } from "lucide-react";
import Link from "next/link";
import { AppShell, Button, Field, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { formatMoney, toMinorUnits } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Quote = components["schemas"]["QuoteContributionResponseDto"];

export default function FeesPage() {
  const [slug, setSlug] = useState("");
  const [amount, setAmount] = useState("100");
  const [currency, setCurrency] = useState("NGN");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function getQuote(event: FormEvent) {
    event.preventDefault();
    setError("");
    setQuote(null);
    setBusy(true);
    try {
      const amountKobo = toMinorUnits(amount);
      const result = await api.post<Quote>(`/public/flows/${encodeURIComponent(slug.trim())}/quote`, {
        amountKobo,
        paymentCurrency: currency,
      }, { auth: false });
      setQuote(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The fee estimate could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="page-intro"><div><h1>See what a contribution costs.</h1><p>Get the current breakdown for a specific group fund and payment currency.</p></div></div>
      <div className="content-grid two">
        <section className="card card-pad">
          <div className="card-title"><h2>Get a live estimate</h2></div>
          <p className="card-subtitle">Use the fund link slug, the part after riveflow.app/f/.</p>
          <form className="form-stack" onSubmit={(event) => void getQuote(event)}>
            <Field label="Fund link slug" name="slug" placeholder="e.g. ama-clinic-visit" required value={slug} onChange={setSlug} />
            <Field label="Contribution amount" name="amount" type="number" placeholder="100.00" required value={amount} onChange={setAmount} min="1" />
            <label className="field"><span className="field-label">Payment currency</span><select value={currency} onChange={(event) => setCurrency(event.target.value)}><option value="NGN">Nigerian naira (NGN)</option><option value="GHS">Ghanaian cedi (GHS)</option><option value="USD">US dollar (USD)</option><option value="KES">Kenyan shilling (KES)</option></select></label>
            {error && <Notice tone="error">{error}</Notice>}
            <Button type="submit" disabled={busy || !slug.trim()}>{busy ? "Checking current fees…" : "Show breakdown"}</Button>
          </form>
        </section>
        <section className="card card-pad">
          <div className="card-title"><h2>Your breakdown</h2></div>
          {quote ? (
            <div className="fees-breakdown">
              <div className="fee-line"><span>Contribution to the fund</span><strong>{formatMoney(quote.flowAmountMinor, quote.flowCurrency)}</strong></div>
              <div className="fee-line"><span>Payment processing</span><strong>{formatMoney(quote.koraFeeMinor, quote.paymentCurrency)}</strong></div>
              <div className="fee-line"><span>riveflow fee</span><strong>{formatMoney(quote.riveFeeMinor, quote.paymentCurrency)}</strong></div>
              <div className="fee-line"><span>Total fees</span><strong>{formatMoney(quote.totalFeeMinor, quote.paymentCurrency)}</strong></div>
              <div className="fee-line total"><span>Contributor pays</span><strong>{formatMoney(quote.contributorPaysMinor, quote.paymentCurrency)}</strong></div>
              <div className="fee-line total"><span>Organiser receives</span><strong>{formatMoney(quote.organiserReceivesMinor, quote.flowCurrency)}</strong></div>
              {quote.fxIsIndicative && <Notice><Info size={15} /> The exchange rate is an estimate. The payment provider confirms the final amount at checkout.</Notice>}
            </div>
          ) : (
            <div className="empty-state"><span className="empty-mark"><Info size={19} /></span><h3>Fees depend on the fund</h3><p>Enter a fund link to see its current fees, payment currency, and amount reaching the organiser.</p></div>
          )}
        </section>
      </div>
      <div className="form-actions"><Link href="/" className="text-link"><ArrowLeft size={14} /> Back to riveflow</Link><span className="text-muted text-small">The final amount appears before checkout.</span></div>
    </AppShell>
  );
}
