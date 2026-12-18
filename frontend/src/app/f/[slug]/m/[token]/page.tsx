"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { CircleCheck, LockKeyhole, ShieldCheck } from "lucide-react";
import { Brand, Button, EmptyState, Field, Loading, Notice, SelectField } from "@/components/ui";
import { api } from "@/lib/api";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Portal = components["schemas"]["PublicMemberPortalDto"];
type Quote = components["schemas"]["QuoteContributionResponseDto"];

export default function SplitMemberPage() {
  const { slug, token } = useParams<{ slug: string; token: string }>();
  const [portal, setPortal] = useState<Portal | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await api.get<Portal>(`/public/flows/${encodeURIComponent(slug)}/members/${encodeURIComponent(token)}`, undefined, { auth: false });
      setPortal(result);
      setCurrency(result.currency);
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "This split member link is not available."); }
    finally { setLoading(false); }
  }, [slug, token]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!amount || !portal) { setQuote(null); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const next = await api.post<Quote>(`/public/flows/${encodeURIComponent(slug)}/quote`, { amountKobo: toMinorUnits(amount), paymentCurrency: currency }, { auth: false });
        if (active) setQuote(next);
      } catch { if (active) setQuote(null); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [amount, portal, slug, currency]);

  async function payShare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!portal) return;
    setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      const result = await api.post<components["schemas"]["CreateContributionResponseDto"]>(`/public/flows/${encodeURIComponent(slug)}/contributions`, {
        amountKobo: toMinorUnits(String(values.get("amount") || "")),
        paymentCurrency: currency,
        contributorEmail: String(values.get("email") || "").trim(),
        displayName: portal.memberName,
        identityMode: "ANON_TO_ALL",
        memberToken: token,
        attributionSource: "link",
        redirectUrl: `${appUrl}/r/complete`,
      }, { auth: false });
      sessionStorage.setItem("riveflow-pending-receipt", JSON.stringify({ code: result.receiptCode, reference: result.reference }));
      if (!result.checkoutUrl) throw new Error("Secure checkout was not prepared. Try again in a moment.");
      window.location.assign(result.checkoutUrl);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Payment could not be started."); setBusy(false); }
  }

  if (loading) return <main className="public-shell"><Loading label="Opening your split fund link" /></main>;
  if (!portal) return <main className="receipt-page"><section className="card receipt-card"><Brand /><h1>This member link has expired.</h1><p>{error}</p><Button href="/">Back to riveflow</Button></section></main>;
  const closed = portal.flowStatus !== "ACTIVE";
  return <main className="public-shell"><div className="public-brand"><Brand /><span><LockKeyhole size={14} /> Private member view</span></div>
    <section className="card public-fund-card"><div className="public-fund-body">
      <h1 style={{ marginTop: 0 }}>{portal.flowTitle}</h1><p className="text-muted text-small">This private link is for {portal.memberName}. It does not show other people’s contact details.</p>
      <div className="divider" />
      {portal.shareKobo && <div className="list-row"><span className="list-row-main"><strong>Your share</strong></span><span className="list-row-end"><strong>{formatMoney(portal.shareKobo, portal.currency)}</strong></span></div>}
      <div className="list-row"><span className="list-row-main"><strong>Paid</strong></span><span className="list-row-end"><strong>{formatMoney(portal.paidKobo, portal.currency)}</strong></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Still to pay</strong></span><span className="list-row-end"><strong>{formatMoney(portal.remainingKobo, portal.currency)}</strong><small>{portal.status.toLowerCase()}</small></span></div>
      {portal.payeeName && <div className="notice notice-success" style={{ marginTop: 16 }}><ShieldCheck size={15} /> Payee verified: {portal.payeeName} · {portal.payeeMasked}</div>}
      {portal.remainingKobo !== "0" && !closed && <form className="form-stack" style={{ marginTop: 20 }} onSubmit={(event) => void payShare(event)}>
        {error && <Notice tone="error">{error}</Notice>}
        <Field label={`Amount to pay (${portal.currency})`} name="amount" type="number" value={amount || fromMinorUnits(portal.remainingKobo)} onChange={setAmount} min="1" required />
        <SelectField label="Pay in" name="currency" value={currency} onChange={setCurrency} options={Array.from(new Set([portal.currency, ...portal.acceptedPaymentCurrencies])).map((value) => ({ value, label: value }))} />
        <Field label="Email for your receipt" name="email" type="email" required placeholder="you@example.com" />
        {quote && <div className="fee-live"><div className="fee-line"><span>Fees</span><strong>{formatMoney(quote.totalFeeMinor, quote.paymentCurrency)}</strong></div><div className="fee-line total"><span>You pay</span><strong>{formatMoney(quote.contributorPaysMinor, quote.paymentCurrency)}</strong></div></div>}
        <Button type="submit" disabled={busy || !quote}>{busy ? "Preparing checkout…" : "Pay my share"}</Button>
      </form>}
      {portal.status === "CLEARED" && <div style={{ marginTop: 18 }}><Notice tone="success"><CircleCheck size={15} /> Your share is cleared. You can show the organiser your clearance record.</Notice>{portal.clearanceCode && <div style={{ marginTop: 12 }}><Button href={`/c/${portal.clearanceCode}`}>Open clearance record</Button></div>}</div>}
    </div></section>
    <section className="card public-section"><h2>Your payment history</h2>{portal.timeline.length ? portal.timeline.map((item) => <div className="list-row" key={item.contributionId}><span className="list-row-main"><strong>{item.kind.toLowerCase().replaceAll("_", " ")}</strong><small>{new Date(item.paidAt).toLocaleDateString()} · <Link href={`/r/${item.receiptCode}`}>Check receipt</Link></small></span><span className="list-row-end"><strong>{formatMoney(item.amountKobo, portal.currency)}</strong></span></div>) : <EmptyState title="Your record starts here">Payments made using this link will appear here.</EmptyState>}</section>
    <footer style={{ padding: 22, textAlign: "center" }}><Brand /></footer>
  </main>;
}
