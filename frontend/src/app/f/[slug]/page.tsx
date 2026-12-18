"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  AtSign,
  CalendarDays,
  CircleCheck,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Brand, Button, CheckboxField, Field, Loading, Notice, SelectField, SheetModal } from "@/components/ui";
import { api } from "@/lib/api";
import { formatMoney, progressPercent, toMinorUnits } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type PublicFund = components["schemas"]["PublicFlowDto"];
type Quote = components["schemas"]["QuoteContributionResponseDto"];

export default function PublicFundPage() {
  const { slug } = useParams<{ slug: string }>();
  const [fund, setFund] = useState<PublicFund | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [contributeOpen, setContributeOpen] = useState(false);
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [contributionAmount, setContributionAmount] = useState("");
  const [paymentCurrency, setPaymentCurrency] = useState("NGN");
  const [identityMode, setIdentityMode] = useState("PUBLIC_NAME");
  const [reportReason, setReportReason] = useState("MISLEADING");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [contributionError, setContributionError] = useState("");

  const loadFund = useCallback(async () => {
    try {
      const result = await api.get<PublicFund>(`/public/flows/${encodeURIComponent(slug)}`, undefined, { auth: false });
      setFund(result);
      setError("");
      setOffline(false);
    } catch (reason) {
      if (reason instanceof Error) {
        setError(reason.message);
        setOffline(reason.message.toLowerCase().includes("offline"));
      } else setError("This group fund could not be opened.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => { void loadFund(); }, [loadFund]);
  useEffect(() => {
    if (fund && !fund.acceptedPaymentCurrencies.includes(paymentCurrency) && paymentCurrency !== fund.currency) setPaymentCurrency(fund.currency);
  }, [fund, paymentCurrency]);

  useEffect(() => {
    if (!slug) return;
    let stream: EventSource | null = null;
    let polling = false;
    try {
      stream = new EventSource(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/public/flows/${encodeURIComponent(slug)}/stream`);
      stream.onmessage = () => void loadFund();
      stream.onerror = () => { polling = true; };
    } catch {
      polling = true;
    }
    const timer = window.setInterval(() => {
      if (polling || !stream || stream.readyState !== EventSource.OPEN) void loadFund();
    }, 25000);
    return () => { stream?.close(); window.clearInterval(timer); };
  }, [slug, loadFund]);

  useEffect(() => {
    function updateOnline() { setOffline(!navigator.onLine); if (navigator.onLine) void loadFund(); }
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => { window.removeEventListener("online", updateOnline); window.removeEventListener("offline", updateOnline); };
  }, [loadFund]);

  const publicNames = fund?.ledgerVisibility === "FULL" || fund?.ledgerVisibility === "NAMES_ONLY";
  const publicAmounts = fund?.ledgerVisibility === "FULL" || fund?.ledgerVisibility === "AMOUNTS_ONLY";
  const progress = useMemo(() => fund ? progressPercent(fund.raisedKobo, fund.targetKobo) : 0, [fund]);

  useEffect(() => {
    if (!fund || !contributeOpen || !contributionAmount) { setQuote(null); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setQuoteError("");
      try {
        const result = await api.post<Quote>(`/public/flows/${encodeURIComponent(slug)}/quote`, {
          amountKobo: toMinorUnits(contributionAmount),
          paymentCurrency,
        }, { auth: false });
        if (active) setQuote(result);
      } catch (reason) {
        if (active) {
          setQuote(null);
          setQuoteError(reason instanceof Error ? reason.message : "The fee estimate is not available yet.");
        }
      }
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [fund, contributeOpen, contributionAmount, paymentCurrency, slug]);

  async function submitContribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fund) return;
    setBusy(true); setContributionError("");
    const values = new FormData(event.currentTarget);
    try {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;
      const result = await api.post<components["schemas"]["CreateContributionResponseDto"]>(
        `/public/flows/${encodeURIComponent(slug)}/contributions`,
        {
          amountKobo: toMinorUnits(String(values.get("amount") || "")),
          paymentCurrency,
          contributorEmail: String(values.get("email") || "").trim(),
          displayName: String(values.get("name") || "").trim(),
          identityMode,
          amountHidden: values.get("amountHidden") === "on",
          message: String(values.get("message") || "").trim() || undefined,
          passcode: String(values.get("passcode") || "").trim() || undefined,
          attributionSource: "link",
          redirectUrl: `${appUrl}/r/complete`,
        },
        { auth: false },
      );
      sessionStorage.setItem("riveflow-pending-receipt", JSON.stringify({ code: result.receiptCode, reference: result.reference }));
      if (!result.checkoutUrl) throw new Error("Checkout was not created. Please try again or choose another payment method.");
      window.location.assign(result.checkoutUrl);
    } catch (reason) {
      setContributionError(reason instanceof Error ? reason.message : "Your payment could not be started.");
      setBusy(false);
    }
  }

  async function submitPledge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fund) return;
    setBusy(true); setContributionError("");
    const values = new FormData(event.currentTarget);
    try {
      await api.post(`/public/flows/${encodeURIComponent(slug)}/pledges`, {
        name: String(values.get("name") || "").trim(),
        contact: String(values.get("contact") || "").trim(),
        amountKobo: toMinorUnits(String(values.get("amount") || "")),
        promisedFor: new Date(`${String(values.get("date"))}T12:00:00`).toISOString(),
      }, { auth: false });
      setPledgeOpen(false);
      setMessage("Your pledge was added. The organiser can see it in the fund record.");
      await loadFund();
    } catch (reason) { setContributionError(reason instanceof Error ? reason.message : "Your pledge could not be added."); }
    finally { setBusy(false); }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setContributionError("");
    const values = new FormData(event.currentTarget);
    try {
      const result = await api.post<components["schemas"]["CreateReportResponseDto"]>(`/public/flows/${encodeURIComponent(slug)}/reports`, {
        reason: String(values.get("reason")),
        details: String(values.get("details") || "").trim(),
        reporterContact: String(values.get("contact") || "").trim() || undefined,
      }, { auth: false });
      setReportOpen(false);
      setMessage(result.flowFrozen ? "Thanks for reporting this. The fund is temporarily paused while it is reviewed." : "Thanks. Your report has been sent for review.");
    } catch (reason) { setContributionError(reason instanceof Error ? reason.message : "The report could not be sent."); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="public-shell"><Loading label="Opening this group fund" /></div>;
  if (!fund) return <main className="error-screen"><Brand /><h1>This link is not available.</h1><p>{error || "Check with the person who shared it. The group fund may have closed."}</p>{offline && <Notice tone="error">You seem to be offline. Reconnect and try again.</Notice>}<Button href="/">Back to riveflow</Button></main>;

  const closed = fund.status !== "ACTIVE";
  const fundCurrency = fund.currency;
  const rosterVisible = fund.showRoster && ["FULL", "NAMES_ONLY"].includes(fund.ledgerVisibility);

  return (
    <main className="public-shell">
      <div className="public-brand"><Brand /><span><ShieldCheck size={14} /> A clear group record</span></div>
      {offline && <div style={{ marginBottom: 14 }}><Notice tone="error">You seem to be offline. The information shown may be out of date.</Notice></div>}
      {error && <div style={{ marginBottom: 14 }}><Notice tone="error">{error}</Notice></div>}
      {message && <div style={{ marginBottom: 14 }}><Notice tone="success">{message}</Notice></div>}
      <article className="card public-fund-card">
        <div className="public-cover" style={fund.coverImageUrl ? { backgroundImage: `linear-gradient(180deg, transparent 35%, rgba(25,20,30,.6)), url("${fund.coverImageUrl}")`, backgroundPosition: "center", backgroundSize: "cover" } : undefined}><div className="public-cover-inner"><span>{fund.type === "SPLIT" ? "Split fund" : "Group fund"} · {fund.category.replaceAll("_", " ").toLowerCase()}</span></div></div>
        <div className="public-fund-body">
          <div className="fund-status"><CircleCheck size={14} /> {fund.status === "ACTIVE" ? "Accepting contributions" : fund.status.toLowerCase().replaceAll("_", " ")}</div>
          <h1 style={{ marginTop: 9 }}>{fund.title}</h1>
          <div className="public-meta">
            <span><UsersRound size={14} /> Started by {fund.owner.displayName}</span>
            {fund.owner.kycTier !== "TIER_0" && <span><ShieldCheck size={14} /> Verified organiser</span>}
            {fund.deadlineAt && <span><CalendarDays size={14} /> Closes {new Date(fund.deadlineAt).toLocaleDateString()}</span>}
          </div>
          <p className="public-story">{fund.story || "A group fund for people who want to contribute together and keep a clear record."}</p>
          {!!fund.galleryUrls.length && <div className="public-gallery">{fund.galleryUrls.map((url, index) => <img src={url} alt={`${fund.title}, image ${index + 1}`} key={`${url}-${index}`} loading="lazy" />)}</div>}
          <div className="public-progress">
            <div className="public-amount"><strong>{formatMoney(fund.raisedKobo, fundCurrency)}</strong><span>raised</span></div>
            {fund.targetKobo && <><div className="progress-track" style={{ marginTop: 13 }}><span style={{ width: `${progress}%` }} /></div><div className="progress-meta"><span>{progress}% of goal</span><span>{formatMoney(fund.targetKobo, fundCurrency)}</span></div></>}
          </div>
          {fund.payee && <div className="notice notice-success"><ShieldCheck size={15} /> Payee verified: {fund.payee.resolvedName}{fund.payee.bankName ? ` · ${fund.payee.bankName}` : ""} · <span className="mono-code">{fund.payee.accountMasked}</span></div>}
          {fund.hasPasscode && <div style={{ marginTop: 13 }}><Notice><LockKeyhole size={15} /> This group fund is shared privately. Ask the organiser for the passcode.</Notice></div>}
          <div className="public-action-list">
            <Button variant="dark" disabled={closed || offline} onClick={() => { setContributeOpen(true); setContributionError(""); }}>{fund.type === "SPLIT" ? "Pay your share" : "Contribute to this fund"}</Button>
            <Button variant="outline" disabled={closed || offline} onClick={() => { setPledgeOpen(true); setContributionError(""); }}>Make a pledge</Button>
          </div>
          <div className="public-meta" style={{ justifyContent: "space-between", marginTop: 17 }}>
            <span><Eye size={14} /> {fund.ledgerVisibility.replaceAll("_", " ").toLowerCase()} record</span>
            <button className="text-link" style={{ border: 0, background: "none", cursor: "pointer" }} onClick={() => { setReportOpen(true); setContributionError(""); }}>Report this fund</button>
          </div>
        </div>
      </article>

      {fund.updates.length > 0 && <section className="card public-section"><h2>Updates from the organiser</h2>{fund.updates.filter((item) => !item.isDeleted).map((item) => <div className="list-row" key={item.id}><span className="list-row-main"><strong>{item.isSystem ? "Fund activity" : "A note from the organiser"}</strong><small>{new Date(item.createdAt).toLocaleDateString()}</small><p style={{ margin: "9px 0 0", color: "var(--ink-soft)", fontSize: 12, lineHeight: 1.7 }}>{item.body}</p></span></div>)}</section>}

      {fund.contributions.length > 0 && <section className="card public-section"><h2>Recent contributions</h2><p className="card-subtitle">Names and amounts are shown according to the organiser’s privacy settings.</p>
        {fund.contributions.map((item) => <div className="list-row" key={item.id}>
          <span className="list-row-main"><strong>{publicNames && !item.isAnonymous ? item.displayName : "A contributor"}</strong><small>{new Date(item.paidAt).toLocaleDateString()}</small>{fund.showMessages && item.message && <small>{item.message}</small>}</span>
          <span className="list-row-end"><strong>{publicAmounts && !item.amountHidden && item.amountKobo ? formatMoney(item.amountKobo, fundCurrency) : <EyeOff size={14} aria-label="Amount private" />}</strong><small><Link href={`/r/${item.receiptCode}`}>Check receipt</Link></small></span>
        </div>)}
      </section>}

      {rosterVisible && fund.roster.length > 0 && <section className="card public-section"><h2>Split roster</h2>{fund.roster.map((person, index) => <div className="list-row" key={`${person.name}-${index}`}><span className="list-row-main"><strong>{publicNames ? person.name : "Group member"}</strong><small>{person.status.toLowerCase()}</small></span><span className="list-row-end"><strong>{publicAmounts && person.shareKobo ? formatMoney(person.shareKobo, fundCurrency) : "Private"}</strong><small>{publicAmounts ? formatMoney(person.paidKobo, fundCurrency) : "Share hidden"}</small></span></div>)}</section>}

      {fund.payouts.length > 0 && <section className="card public-section"><h2>Money released</h2><p className="card-subtitle">Payouts are part of the shared fund record.</p>{fund.payouts.map((payout) => <div className="list-row" key={payout.id}><span className="list-row-main"><strong>{payout.purpose}</strong><small>{payout.paidAt ? new Date(payout.paidAt).toLocaleDateString() : "Processed"}</small></span><span className="list-row-end"><strong>{formatMoney(payout.amountKobo, fundCurrency)}</strong><small>Released</small></span></div>)}</section>}

      {fund.payee && <section className="public-section" style={{ padding: 0 }}><div className="notice notice-info"><ShieldCheck size={15} /> Your payment goes to a verified {fund.payee.rail === "BANK_ACCOUNT" ? "bank account" : "mobile money account"}. Contributions go through a secure checkout.</div></section>}
      <footer style={{ padding: "25px 0 0", textAlign: "center" }}><Brand /><p className="text-muted text-small">A group fund record you can check.</p><Link className="text-link" href="/">About riveflow</Link></footer>

      {contributeOpen && <SheetModal title="Contribute to this group fund" onClose={() => setContributeOpen(false)}>
        <p className="text-muted text-small" style={{ marginTop: 0 }}>{fund.title}</p>
        {contributionError && <Notice tone="error">{contributionError}</Notice>}
        <form className="form-stack" onSubmit={(event) => void submitContribution(event)}>
          <Field label={`Amount (${fundCurrency})`} name="amount" type="number" placeholder="0.00" required min="1" value={contributionAmount} onChange={setContributionAmount} />
          <SelectField label="Pay in" name="paymentCurrency" value={paymentCurrency} onChange={setPaymentCurrency} options={Array.from(new Set([fundCurrency, ...fund.acceptedPaymentCurrencies])).map((currency) => ({ value: currency, label: currency }))} />
          {quote && <div className="fee-live tabular-money"><div className="fee-line"><span>To the fund</span><strong>{formatMoney(quote.flowAmountMinor, quote.flowCurrency)}</strong></div><div className="fee-line"><span>Fees</span><strong>{formatMoney(quote.totalFeeMinor, quote.paymentCurrency)}</strong></div><div className="fee-line total"><span>You pay</span><strong>{formatMoney(quote.contributorPaysMinor, quote.paymentCurrency)}</strong></div></div>}
          {quoteError && <Notice tone="error">{quoteError}</Notice>}
          <Field label="Your name" name="name" placeholder="Name to show the group" icon={<UserRound size={14} />} required />
          <Field label="Email for your receipt" name="email" type="email" autoComplete="email" placeholder="you@example.com" icon={<AtSign size={14} />} required />
          <SelectField label="Name visibility" name="identityMode" value={identityMode} onChange={setIdentityMode} options={[{ value: "PUBLIC_NAME", label: "Show my name" }, { value: "FIRST_NAME", label: "Show my first name" }, { value: "ANON_TO_PUBLIC", label: "Show as anonymous publicly" }, { value: "ANON_TO_ALL", label: "Contribute privately" }]} />
          <CheckboxField name="amountHidden" label="Hide my amount from the public record" />
          {fund.showMessages && <Field label="Message (optional)" name="message" placeholder="A short note for the group" />}
          {fund.hasPasscode && <Field label="Fund passcode" name="passcode" type="password" icon={<KeyRound size={14} />} required placeholder="Ask the organiser for the passcode" />}
          <Notice><ShieldCheck size={15} /> The fee breakdown is shown before checkout. Your receipt will be ready after you pay.</Notice>
          <Button type="submit" variant="dark" disabled={busy || offline || !quote}>{busy ? "Preparing checkout..." : "Continue to payment"}</Button>
        </form>
      </SheetModal>}

      {pledgeOpen && <SheetModal title="Make a pledge" onClose={() => setPledgeOpen(false)}>
        <p className="text-muted text-small" style={{ marginTop: 0 }}>Let the organiser know what you plan to contribute and when.</p>
        {contributionError && <Notice tone="error">{contributionError}</Notice>}
        <form className="form-stack" onSubmit={(event) => void submitPledge(event)}><Field label="Your name" name="name" icon={<UserRound size={14} />} required placeholder="Full name" /><Field label="Contact" name="contact" icon={<AtSign size={14} />} required placeholder="Email or phone" /><Field label={`Pledge amount (${fundCurrency})`} name="amount" type="number" required min="1" placeholder="0.00" /><Field label="When do you plan to contribute?" name="date" type="date" required min={new Date().toISOString().slice(0, 10)} /><Button type="submit" variant="dark" disabled={busy}>{busy ? "Saving pledge..." : "Add my pledge"}</Button></form>
      </SheetModal>}

      {reportOpen && <SheetModal title="Report this group fund" onClose={() => setReportOpen(false)}>
        <p className="text-muted text-small" style={{ marginTop: 0 }}>Tell us what concerns you. Reports are reviewed by the riveflow team.</p>
        {contributionError && <Notice tone="error">{contributionError}</Notice>}
        <form className="form-stack" onSubmit={(event) => void submitReport(event)}><SelectField label="Reason" name="reason" value={reportReason} onChange={setReportReason} options={[{ value: "MISLEADING", label: "The fund details seem misleading" }, { value: "FRAUD", label: "I suspect fraud" }, { value: "HARMFUL", label: "The content is harmful" }, { value: "OTHER", label: "Something else" }]} /><Field label="What should we know?" name="details" as="textarea" required placeholder="Share the details that might help us review this." /><Field label="Contact (optional)" name="contact" icon={<AtSign size={14} />} placeholder="Email or phone, if you want us to follow up" /><Button type="submit" variant="dark" disabled={busy}>{busy ? "Sending..." : "Send report"}</Button></form>
      </SheetModal>}
    </main>
  );
}
