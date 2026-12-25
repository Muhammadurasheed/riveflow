"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, RefreshCw, ShieldCheck } from "lucide-react";
import { AppShell, Button, ConfirmModal, EmptyState, Loading, Notice, PromptModal } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Overview = components["schemas"]["AdminOverviewDto"];
type Profile = components["schemas"]["UserProfileDto"];

export default function AdminPage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [recoverOpen, setRecoverOpen] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const [person, overview] = await Promise.all([
        api.get<Profile>("/users/me"),
        api.get<Overview>("/admin/overview"),
      ]);
      setProfile(person);
      setData(overview);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Admin information could not be loaded."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (ready && !user) router.replace("/auth");
    if (user) void load();
  }, [ready, user, router, load]);

  async function action(path: string, body?: unknown, success = "Change saved.") {
    setBusy(true); setError(""); setNotice("");
    try { await api.post(path, body); setNotice(success); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "That action could not be completed."); }
    finally { setBusy(false); }
  }

  async function rejectPayout(id: string, reason: string) {
    setRejectId(null);
    await action(`/admin/payouts/${id}/reject`, { reason }, "Payout request rejected.");
  }

  async function recover() {
    setRecoverOpen(false);
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api.post<components["schemas"]["RecoveryRunResultDto"]>("/admin/recovery/run");
      setNotice(`Recovery check complete. ${result.completed} completed, ${result.compensated} reversed, ${result.stillProcessing} still processing.`);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The recovery check could not run."); }
    finally { setBusy(false); }
  }

  if (!ready || !user) return null;
  if (loading) return <AppShell><Loading label="Checking admin access" /></AppShell>;
  if (profile?.role !== "ADMIN") return <AppShell><div className="error-screen"><ShieldCheck size={32} /><h1>Admin access only.</h1><p>This area is for authorised riveflow reviewers.</p><Button href="/app">Back to your funds</Button></div></AppShell>;

  return <AppShell>
    <div className="page-intro"><div><h1>Keep funds safe and clear.</h1><p>Review payouts, identity checks, reports, and payment processing records.</p></div><Button variant="outline" disabled={busy} onClick={() => void load()}><RefreshCw size={14} /> Refresh</Button></div>
    {error && <div style={{ marginBottom: 14 }}><Notice tone="error">{error}</Notice></div>}{notice && <div style={{ marginBottom: 14 }}><Notice tone="success">{notice}</Notice></div>}
    {data && <>
      <div className="content-grid three" style={{ marginBottom: 22 }}><div className="card metric-card"><div className="metric-label">Payouts to review</div><div className="metric-value">{data.payoutQueue.length}</div><div className="metric-caption">Awaiting a decision</div></div><div className="card metric-card"><div className="metric-label">Identity checks</div><div className="metric-value">{data.kycQueue.length}</div><div className="metric-caption">Waiting for review</div></div><div className="card metric-card"><div className="metric-label">Reports</div><div className="metric-value">{data.reports.length}</div><div className="metric-caption">Need a closer look</div></div></div>
      <div className="content-grid two">
        <section className="card card-pad"><div className="card-title"><h2>Payout requests</h2></div>{data.payoutQueue.length ? data.payoutQueue.map((item) => <article className="list-row" key={item.id}><span className="list-row-main"><strong>{item.flowTitle} · {item.purpose}</strong><small>{item.requesterEmail} · {item.requesterKycTier.replace("TIER_", "Tier ")} · {item.payeeResolvedName} ({item.payeeMasked})</small></span><span className="list-row-end"><strong>{formatAmount(item.amountKobo, item.currency)}</strong><small>{item.status.toLowerCase().replaceAll("_", " ")}</small></span><div className="action-row"><Button disabled={busy} onClick={() => void action(`/admin/payouts/${item.id}/approve`, { executeNow: true }, "Payout approved.")}><Check size={13} /> Approve</Button><Button variant="outline" disabled={busy} onClick={() => setRejectId(item.id)}>Reject</Button></div></article>) : <EmptyState title="No payouts to review">New payout requests will appear here.</EmptyState>}</section>
        <section className="card card-pad"><div className="card-title"><h2>Identity checks</h2></div>{data.kycQueue.length ? data.kycQueue.map((item) => <article className="list-row" key={item.auditId}><span className="list-row-main"><strong>{item.displayName}</strong><small>{item.email} · {item.documentType.replaceAll("_", " ").toLowerCase()}{item.organisationName ? ` · ${item.organisationName}` : ""}</small></span><span className="action-row"><Button variant="outline" disabled={busy} onClick={() => void action(`/admin/users/${item.userId}/kyc`, { decision: "APPROVE" }, "Identity check approved.")}>Approve</Button><Button variant="quiet" disabled={busy} onClick={() => void action(`/admin/users/${item.userId}/kyc`, { decision: "REJECT", note: "Please submit a clearer document." }, "Identity check returned for review.")}>Return</Button></span></article>) : <EmptyState title="No identity checks waiting">New submissions will appear here.</EmptyState>}</section>
        <section className="card card-pad"><div className="card-title"><h2>Reports</h2></div>{data.reports.length ? data.reports.map((item) => <article className="list-row" key={item.id}><span className="list-row-main"><strong>{item.flowTitle} · {item.reason.replaceAll("_", " ").toLowerCase()}</strong><small>{item.details}</small><small><a className="text-link" href={`/f/${item.flowSlug}`}>Open public fund</a> · {item.status.toLowerCase()}</small></span><span className="action-row"><Button variant="outline" disabled={busy} onClick={() => void action(`/admin/reports/${item.id}/resolve`, { status: "DISMISSED" }, "Report dismissed.")}>Dismiss</Button><Button disabled={busy} onClick={() => void action(`/admin/reports/${item.id}/resolve`, { status: "ACTIONED" }, "Report marked as actioned.")}>Actioned</Button>{item.flowStatus !== "UNDER_REVIEW" ? <Button variant="quiet" disabled={busy} onClick={() => void action(`/admin/flows/${item.flowId}/freeze`, undefined, "Group fund frozen for review.")}>Freeze</Button> : <Button variant="quiet" disabled={busy} onClick={() => void action(`/admin/flows/${item.flowId}/unfreeze`, undefined, "Group fund reopened.")}>Unfreeze</Button>}</span></article>) : <EmptyState title="No reports waiting">New fund reports will appear here.</EmptyState>}</section>
        <section className="card card-pad"><div className="card-title"><h2>Payment processing</h2><span className="icon-text text-muted text-small"><CircleAlert size={14} /> {data.crashHarnessEnabled ? "Recovery controls enabled" : "Standard processing"}</span></div><p className="text-muted text-small">Check transfers that may need to be completed or reversed.</p><Button variant="outline" disabled={busy} onClick={() => setRecoverOpen(true)}><RefreshCw size={14} /> Run recovery check</Button><div className="divider" /><h3 style={{ margin: "0 0 12px", fontSize: 13 }}>Recent provider events</h3>{data.webhooks.slice(0, 5).map((item) => <div className="list-row" key={item.id}><span className="list-row-main"><strong>{item.provider}</strong><small>{item.eventId}</small></span><span className="list-row-end"><small>{new Date(item.processedAt).toLocaleString()}</small></span></div>)}</section>
      </div>
      <section className="card card-pad" style={{ marginTop: 18 }}><div className="card-title"><h2>Recent review activity</h2></div>{data.auditLogs.slice(0, 8).map((item) => <div className="list-row" key={item.id}><span className="list-row-main"><strong>{item.action.replaceAll("_", " ").toLowerCase()}</strong><small>{item.entity}{item.entityId ? ` · ${item.entityId}` : ""}</small></span><span className="list-row-end"><small>{new Date(item.createdAt).toLocaleString()}</small></span></div>)}</section>
    </>}
    {rejectId && (
      <PromptModal
        title="Reject payout request"
        message="Add a short reason for rejecting this payout. The organiser will see this note."
        label="Rejection reason"
        placeholder="e.g. Payee name does not match fund purpose"
        confirmLabel="Reject payout"
        busy={busy}
        onSubmit={(reason) => void rejectPayout(rejectId, reason)}
        onCancel={() => setRejectId(null)}
      />
    )}
    {recoverOpen && (
      <ConfirmModal
        title="Run payout recovery check?"
        message="This checks any payout transfers that may be stuck and completes or reverses them."
        confirmLabel="Run recovery check"
        cancelLabel="Cancel"
        busy={busy}
        onConfirm={() => void recover()}
        onCancel={() => setRecoverOpen(false)}
      />
    )}
  </AppShell>;
}

function formatAmount(amount: string, currency: string) {
  return formatMoney(amount, currency);
}
