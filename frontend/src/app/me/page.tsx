"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { AppShell, Button, ConfirmModal, EmptyState, Field, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type History = components["schemas"]["MeHistoryResponseDto"];

export default function MyContributionsPage() {
  return <Suspense fallback={<AppShell><Loading label="Opening your contribution history" /></AppShell>}><MyContributionsContent /></Suspense>;
}

function MyContributionsContent() {
  const search = useSearchParams();
  const token = search.get("token");
  const [email, setEmail] = useState("");
  const [history, setHistory] = useState<History | null>(null);
  const [loading, setLoading] = useState(!!token);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [anonymizeOpen, setAnonymizeOpen] = useState(false);

  useEffect(() => {
    if (!token) return;
    api.get<History>("/public/me", { token }, { auth: false, headers: { "x-me-token": token } })
      .then(setHistory)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Your contributions could not be loaded."))
      .finally(() => setLoading(false));
  }, [token]);

  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await api.post<components["schemas"]["MagicLinkAckDto"]>("/public/me/magic-link", { email }, { auth: false });
      setNotice("Check your inbox for a private link to your contributions.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The private link could not be sent."); }
    finally { setBusy(false); }
  }

  async function anonymize() {
    if (!token) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api.post<components["schemas"]["AnonymizeMeResponseDto"]>("/public/me/anonymize", { confirmation: "ANONYMIZE" }, { auth: false, headers: { "x-me-token": token }, query: { token } });
      setAnonymizeOpen(false);
      setNotice(result.anonymized ? `${result.recordsUpdated} record${result.recordsUpdated === 1 ? "" : "s"} were updated. Your email is no longer attached.` : "Your records were not changed.");
      setHistory(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your records could not be anonymized.");
      setAnonymizeOpen(false);
    }
    finally { setBusy(false); }
  }

  return <AppShell>
    <div className="page-intro"><div><h1>My contributions</h1><p>Find receipts for group funds you have supported.</p></div></div>
    {error && <div style={{ marginBottom: 16 }}><Notice tone="error">{error}</Notice></div>}
    {notice && <div style={{ marginBottom: 16 }}><Notice tone="success">{notice}</Notice></div>}
    {loading ? <div className="card"><Loading label="Loading your contribution history" /></div> : history ? <section className="card card-pad">
      <div className="card-title"><div><h2>{history.count} contribution{history.count === 1 ? "" : "s"}</h2><p className="card-subtitle" style={{ margin: "5px 0 0" }}>Only you can open this list with your private link.</p></div><span className="icon-text text-muted text-small"><ShieldCheck size={15} /> Private</span></div>
      {!history.items.length ? <EmptyState title="No contributions yet">When you contribute to a group fund, its receipt will appear here.</EmptyState> : history.items.map((item) => <div className="list-row" key={item.id}><span className="list-row-main"><strong>{item.flowTitle}</strong><small>{new Date(item.paidAt).toLocaleDateString()} · {item.source === "CASH_RECORDED" ? "Cash record" : "Online payment"}</small></span><span className="list-row-end"><strong>{item.amountHidden ? "Hidden" : formatMoney(item.amountKobo, item.currency)}</strong><small><a className="text-link" href={`/r/${item.receiptCode}`}>Open receipt</a></small></span></div>)}
      <div className="divider" /><Button variant="outline" disabled={busy} onClick={() => setAnonymizeOpen(true)}>Remove my email from these records</Button>
    </section> : <div className="content-grid two">
      <section className="card card-pad"><div className="card-title"><h2><span className="icon-text"><Mail size={17} /> Get a private link</span></h2></div><p className="card-subtitle">We will send a one-time link to the email address used when you contributed.</p><form className="form-stack" onSubmit={(event) => void requestLink(event)}><Field label="Email address" name="email" type="email" required value={email} onChange={setEmail} placeholder="you@example.com" /><Button type="submit" disabled={busy}>{busy ? "Sending…" : "Email me a private link"}</Button></form></section>
      <section className="card card-pad"><h2 style={{ margin: "0 0 8px", fontFamily: "var(--font-display)", letterSpacing: "-.05em" }}>Your history stays yours.</h2><p className="text-muted text-small" style={{ lineHeight: 1.8 }}>The private link expires. You can also ask to remove your email identity from contribution records at any time.</p></section>
    </div>}
    {anonymizeOpen && (
      <ConfirmModal
        title="Remove your email from these records?"
        message="Your email identity will be unlinked from these contribution records. This cannot be undone."
        confirmLabel="Remove email"
        cancelLabel="Keep records"
        tone="danger"
        busy={busy}
        onConfirm={() => void anonymize()}
        onCancel={() => setAnonymizeOpen(false)}
      />
    )}
  </AppShell>;
}
