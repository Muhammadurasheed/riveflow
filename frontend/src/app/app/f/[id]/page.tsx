"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowRight,
  Bell,
  Check,
  Copy,
  FileUp,
  Link2,
  LoaderCircle,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  Share2,
  UserRoundPlus,
} from "lucide-react";
import { AppShell, Button, CheckboxField, ConfirmModal, EmptyState, Field, Loading, Notice, PromptModal, SelectField } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Overview = components["schemas"]["FlowOverviewDto"];
type Flow = components["schemas"]["FlowResponseDto"];
type Contribution = components["schemas"]["OrganiserContributionItemDto"];
type Member = components["schemas"]["MemberResponseDto"];
type Pledge = components["schemas"]["PledgeResponseDto"];
type PayoutOverview = components["schemas"]["FlowPayoutsOverviewDto"];
type Update = components["schemas"]["FlowUpdateResponseDto"];
type ShareKit = components["schemas"]["ShareKitDto"];
type Institution = components["schemas"]["InstitutionDirectoryItemDto"];
type SignedUpload = components["schemas"]["SignedUploadResponseDto"];
type Document = components["schemas"]["CreateDocumentDto"];
type LedgerEntry = components["schemas"]["LedgerEntryResponseDto"];

const tabs = ["Overview", "Contributions", "People", "Pledges", "Ledger", "Payouts", "Updates", "Share", "Settings"] as const;
type Tab = typeof tabs[number];

export default function FundManagementPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>("Overview");
  const [loading, setLoading] = useState(true);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [nudgeList, setNudgeList] = useState<components["schemas"]["BulkNudgeItemDto"][]>([]);
  const [pledges, setPledges] = useState<Pledge[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [payouts, setPayouts] = useState<PayoutOverview | null>(null);
  const [updates, setUpdates] = useState<Update[]>([]);
  const [shareKit, setShareKit] = useState<ShareKit | null>(null);
  const [collaborators, setCollaborators] = useState<components["schemas"]["FlowCollaboratorDto"][]>([]);
  const [documents, setDocuments] = useState<unknown[]>([]);
  const [currentPayee, setCurrentPayee] = useState<components["schemas"]["PayeeResponseDto"] | null>(null);
  const [cashOpen, setCashOpen] = useState(false);
  const [addPersonOpen, setAddPersonOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<Contribution | null>(null);
  const [working, setWorking] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const [result, flow] = await Promise.all([
        api.get<Overview>(`/flows/${id}/overview`),
        api.get<Flow>(`/flows/${id}`),
      ]);
      setOverview({ ...result, flow });
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The fund details could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (ready && !user) router.replace("/auth");
    if (ready && user) void loadOverview();
  }, [ready, user, router, loadOverview]);

  useEffect(() => {
    if (!user || !id) return;
    const timer = window.setInterval(() => void loadOverview(), 30000);
    return () => window.clearInterval(timer);
  }, [user, id, loadOverview]);

  const loadTab = useCallback(async (nextTab: Tab) => {
    if (!id) return;
    setSectionLoading(true);
    setError("");
    try {
      if (nextTab === "Contributions") {
        const page = await api.get<components["schemas"]["OrganiserContributionsPageDto"]>(`/flows/${id}/contributions`, { limit: 50 });
        setContributions(page.items);
      } else if (nextTab === "People") {
        const [list, nudges] = await Promise.all([
          api.get<Member[]>(`/flows/${id}/members`),
          api.get<components["schemas"]["BulkNudgeItemDto"][]>(`/flows/${id}/members/nudge-list`),
        ]);
        setMembers(list);
        setNudgeList(nudges);
      } else if (nextTab === "Pledges") {
        setPledges(await api.get<Pledge[]>(`/flows/${id}/pledges`));
      } else if (nextTab === "Ledger") {
        setLedger(await api.get<LedgerEntry[]>(`/flows/${id}/ledger`, { limit: 50 }));
      } else if (nextTab === "Payouts") {
        setPayouts(await api.get<PayoutOverview>(`/flows/${id}/payouts`));
      } else if (nextTab === "Updates") {
        setUpdates(await api.get<Update[]>(`/flows/${id}/updates`));
      } else if (nextTab === "Share") {
        setShareKit(await api.get<ShareKit>(`/flows/${id}/share-kit`));
      } else if (nextTab === "Settings") {
        const [team, docs, savedPayee] = await Promise.all([
          api.get<components["schemas"]["FlowCollaboratorDto"][]>(`/flows/${id}/collaborators`),
          api.get<unknown[]>(`/flows/${id}/documents`),
          api.get<components["schemas"]["PayeeResponseDto"]>(`/flows/${id}/payee`).catch((reason: unknown) => {
            if (reason instanceof ApiError && reason.status === 404) return null;
            throw reason;
          }),
        ]);
        setCollaborators(team);
        setDocuments(docs);
        setCurrentPayee(savedPayee);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `The ${nextTab.toLowerCase()} could not be loaded.`);
    } finally {
      setSectionLoading(false);
    }
  }, [id]);

  function selectTab(nextTab: Tab) {
    setTab(nextTab);
    setError("");
    if (nextTab !== "Overview") void loadTab(nextTab);
  }

  async function runAction(action: "publish" | "pause" | "resume" | "close" | "duplicate") {
    setError("");
    setStatusMessage("");
    setWorking(true);
    try {
      const result = await api.post<Flow>(`/flows/${id}/${action}`);
      if (action === "duplicate") {
        setStatusMessage("A copy of this group fund is ready.");
        router.push(`/app/f/${result.id}`);
        return;
      }
      setStatusMessage(action === "publish" ? "Your group fund is published." : `Your group fund is ${action === "close" ? "closed" : `${action}d`}.`);
      await loadOverview();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That change could not be made.");
    } finally {
      setWorking(false);
    }
  }

  async function deleteDraft() {
    setWorking(true); setError("");
    try {
      await api.delete(`/flows/${id}`);
      setDeleteConfirmOpen(false);
      router.replace("/app");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The draft could not be deleted.");
      setDeleteConfirmOpen(false);
      setWorking(false);
    }
  }

  async function recordCash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      await api.post(`/flows/${id}/cash`, {
        amountKobo: toMinorUnits(String(values.get("amount") || "")),
        displayName: String(values.get("name") || "").trim(),
        note: String(values.get("note") || "").trim() || undefined,
        flowMemberId: String(values.get("flowMemberId") || "").trim() || undefined,
      });
      setCashOpen(false);
      setStatusMessage("Cash payment added to the record.");
      await loadOverview();
      if (tab === "Contributions") await loadTab(tab);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Cash payment could not be recorded.");
    } finally {
      setWorking(false);
    }
  }

  async function reverseCash(contribution: Contribution, reason: string) {
    setWorking(true);
    try {
      await api.post(`/flows/${id}/cash/${contribution.id}/reverse`, { reason: reason.trim() });
      setReverseTarget(null);
      setStatusMessage("Cash entry reversed. The record has been updated.");
      await Promise.all([loadOverview(), loadTab("Contributions")]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Cash entry could not be reversed.");
    } finally {
      setWorking(false);
    }
  }

  async function downloadCsv() {
    setError("");
    try {
      const token = await user?.getIdToken();
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/flows/${id}/export.csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error("The contribution export could not be prepared.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${overview?.flow.title || "group-fund"}-contributions.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The export could not be downloaded.");
    }
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setStatusMessage("Copied to clipboard.");
    } catch {
      setError("Could not copy. Select and copy the link instead.");
    }
  }

  if (!ready || !user) return null;
  if (loading) return <AppShell><Loading label="Loading your group fund" /></AppShell>;
  if (!overview) return <AppShell><div className="error-screen"><h1>We could not open this fund.</h1><p>{error || "Check the link and try again."}</p><Button href="/app">Back to my funds</Button></div></AppShell>;

  const flow = overview.flow;
  const progress = flow.targetKobo && BigInt(flow.targetKobo) > 0n ? Math.min(100, Number(BigInt(flow.raisedKobo || 0) * 100n / BigInt(flow.targetKobo))) : 0;
  const canEdit = flow.status !== "CLOSED";

  return (
    <AppShell>
      <div className="page-intro">
        <div><span className="page-kicker">{flow.type === "SPLIT" ? "Split fund" : "Group fund"} · {flow.status.toLowerCase().replace("_", " ")}</span><h1>{flow.title}</h1><p>Created {new Date(flow.createdAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })} · Share one clear link with your group.</p></div>
        <div className="action-row"><Button href={`/app/f/${id}/share`} variant="outline"><Share2 size={15} /> Share</Button>{flow.status === "DRAFT" ? <Button disabled={working} onClick={() => void runAction("publish")}>Publish fund</Button> : <Button href={`/f/${flow.slug}`} variant="primary">View public page</Button>}</div>
      </div>
      {error && <div style={{ marginBottom: 16 }}><Notice tone="error">{error}</Notice></div>}
      {statusMessage && <div style={{ marginBottom: 16 }}><Notice tone="success">{statusMessage}</Notice></div>}
      <div className="content-grid three" style={{ marginBottom: 25 }}>
        <article className="card metric-card"><div className="metric-label">Raised so far</div><div className="metric-value">{formatMoney(flow.raisedKobo, flow.currency)}</div><div className="metric-caption">{overview.confirmedCount} confirmed contributions</div></article>
        <article className="card metric-card"><div className="metric-label">Available to disburse</div><div className="metric-value">{formatMoney(overview.availableToDisburseKobo, flow.currency)}</div><div className="metric-caption">Settled funds, less previous payouts</div></article>
        <article className="card metric-card"><div className="metric-label">{flow.type === "SPLIT" ? "People on the split" : "Pledges"}</div><div className="metric-value">{flow.type === "SPLIT" ? overview.confirmedCount : overview.pledgedCount}</div><div className="metric-caption">{flow.type === "SPLIT" ? "Check who has paid their share" : `${formatMoney(overview.pledgedTotalKobo, flow.currency)} promised`}</div></article>
      </div>
      <div className="tab-row" role="tablist" aria-label="Group fund sections">{tabs.map((name) => <button key={name} role="tab" aria-selected={tab === name} className={`tab-button ${tab === name ? "active" : ""}`} onClick={() => selectTab(name)}>{name}</button>)}</div>
      {sectionLoading ? <div className="card"><Loading label={`Loading ${tab.toLowerCase()}`} /></div> : (
        <div>
          {tab === "Overview" && <OverviewPanel flow={flow} overview={overview} progress={progress} canEdit={canEdit} working={working} onAction={runAction} onDelete={() => setDeleteConfirmOpen(true)} onCloseFund={() => setCloseConfirmOpen(true)} onOpenUpdates={() => selectTab("Updates")} onCash={() => setCashOpen(!cashOpen)} cashOpen={cashOpen} onCashSubmit={recordCash} />}
          {tab === "Contributions" && <ContributionsPanel items={contributions} currency={flow.currency} onExport={() => void downloadCsv()} onReverse={(item) => setReverseTarget(item)} />}
          {tab === "People" && <PeoplePanel flowId={id} slug={flow.slug} flowType={flow.type} members={members} nudges={nudgeList} currency={flow.currency} addOpen={addPersonOpen} setAddOpen={setAddPersonOpen} reload={() => loadTab("People")} setNotice={setStatusMessage} setError={setError} />}
          {tab === "Pledges" && <PledgesPanel items={pledges} currency={flow.currency} reload={() => loadTab("Pledges")} />}
          {tab === "Ledger" && <LedgerPanel entries={ledger} currency={flow.currency} />}
          {tab === "Payouts" && <PayoutPanel flowId={id} data={payouts} currency={flow.currency} setNotice={setStatusMessage} setError={setError} reload={() => loadTab("Payouts")} />}
          {tab === "Updates" && <UpdatesPanel flowId={id} items={updates} reload={() => loadTab("Updates")} />}
          {tab === "Share" && <SharePanel data={shareKit} copy={copyText} />}
          {tab === "Settings" && <SettingsPanel flow={flow} team={collaborators} documents={documents} currentPayee={currentPayee} inviteOpen={inviteOpen} setInviteOpen={setInviteOpen} uploadOpen={uploadOpen} setUploadOpen={setUploadOpen} reload={() => { void loadOverview(); void loadTab("Settings"); }} setNotice={setStatusMessage} setError={setError} />}
        </div>
      )}
      <div className="form-actions"><Link href="/app" className="text-link">Back to all funds</Link><span className="text-muted text-small">The overview refreshes every 30 seconds.</span></div>
      {deleteConfirmOpen && (
        <ConfirmModal
          title="Delete this draft?"
          message="This draft and its details will be permanently removed. This cannot be undone."
          confirmLabel="Delete draft"
          cancelLabel="Keep draft"
          tone="danger"
          busy={working}
          onConfirm={() => void deleteDraft()}
          onCancel={() => setDeleteConfirmOpen(false)}
        />
      )}
      {closeConfirmOpen && (
        <ConfirmModal
          title="Close this group fund?"
          message="People will no longer be able to contribute once the fund is closed."
          confirmLabel="Close fund"
          cancelLabel="Keep open"
          tone="danger"
          busy={working}
          onConfirm={() => {
            setCloseConfirmOpen(false);
            void runAction("close");
          }}
          onCancel={() => setCloseConfirmOpen(false)}
        />
      )}
      {reverseTarget && (
        <PromptModal
          title="Reverse cash entry"
          message={`Reversing ${reverseTarget.displayName || "this contributor"}'s cash payment adds a balancing entry to the ledger.`}
          label="Reason for reversal"
          placeholder="e.g. Entered twice by mistake"
          confirmLabel="Reverse entry"
          busy={working}
          onSubmit={(reason) => void reverseCash(reverseTarget, reason)}
          onCancel={() => setReverseTarget(null)}
        />
      )}
    </AppShell>
  );
}

function OverviewPanel({ flow, overview, progress, canEdit, working, onAction, onDelete, onCloseFund, onOpenUpdates, onCash, cashOpen, onCashSubmit }: {
  flow: Flow; overview: Overview; progress: number; canEdit: boolean; working: boolean;
  onAction: (action: "publish" | "pause" | "resume" | "close" | "duplicate") => void;
  onDelete: () => void;
  onCloseFund: () => void;
  onOpenUpdates: () => void;
  onCash: () => void; cashOpen: boolean; onCashSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <div className="content-grid two">
    <section className="card card-pad">
      <div className="card-title"><h2>Fund progress</h2><span className={`fund-status status-${flow.status.toLowerCase()}`}>{flow.status.toLowerCase().replace("_", " ")}</span></div>
      <div className="public-amount"><strong>{formatMoney(flow.raisedKobo, flow.currency)}</strong><span>raised</span></div>
      {flow.targetKobo && <><div className="progress-track" style={{ marginTop: 16 }}><span style={{ width: `${progress}%` }} /></div><div className="progress-meta"><span>{progress}% of goal</span><span>{formatMoney(flow.targetKobo, flow.currency)}</span></div></>}
      <div className="content-grid two" style={{ marginTop: 22 }}>
        <div><span className="metric-label">Settling</span><div style={{ marginTop: 5, fontWeight: 700 }}>{formatMoney(overview.pendingSettlementKobo, flow.currency)}</div></div>
        <div><span className="metric-label">Cash recorded</span><div style={{ marginTop: 5, fontWeight: 700 }}>{formatMoney(flow.cashRecordedKobo, flow.currency)}</div></div>
      </div>
      <div className="divider" />
      <div className="action-row">
        {flow.status === "DRAFT" && <Button disabled={working} onClick={() => onAction("publish")}>Publish fund</Button>}
        {flow.status === "DRAFT" && <Button variant="danger" disabled={working} onClick={onDelete}>Delete draft</Button>}
        {flow.status === "ACTIVE" && <Button variant="outline" disabled={working} onClick={() => onAction("pause")}>Pause contributions</Button>}
        {flow.status === "PAUSED" && <Button disabled={working} onClick={() => onAction("resume")}>Resume contributions</Button>}
        {canEdit && <Button variant="outline" onClick={onCash}><Plus size={14} /> Record cash</Button>}
        <Button variant="quiet" disabled={working} onClick={() => onAction("duplicate")}>Make a copy</Button>
        {flow.status !== "CLOSED" && <Button variant="quiet" disabled={working} onClick={onCloseFund}>Close fund</Button>}
      </div>
      {cashOpen && <form className="form-stack" style={{ marginTop: 20 }} onSubmit={onCashSubmit}>
        <div className="divider" /><h3 style={{ margin: 0, fontSize: 14 }}>Add a cash payment</h3>
        <Field label={`Amount (${flow.currency})`} name="amount" type="number" placeholder="0.00" required min="1" />
        <Field label="Name to show in the record" name="name" placeholder="Contributor name" required />
        {flow.type === "SPLIT" && <Field label="Roster member ID (optional)" name="flowMemberId" placeholder="Link this cash payment to a split share" />}
        <Field label="Note (optional)" name="note" placeholder="A short note" />
        <Button type="submit">Add cash to the record</Button>
      </form>}
    </section>
    <section className="card card-pad">
      <div className="card-title"><h2>Verified payout details</h2></div>
      {overview.payee ? <>
        <div className="list-row"><span className="list-row-main"><strong>{overview.payee.resolvedName}</strong><small>{overview.payee.rail.replaceAll("_", " ").toLowerCase()} · {overview.payee.bankName || overview.payee.countryCode}</small></span><span className="list-row-end"><strong>{overview.payee.accountMasked}</strong><small>{overview.payee.nameMatchStatus.toLowerCase()}</small></span></div>
        <p className="text-muted text-small">Verified on {new Date(overview.payee.verifiedAt).toLocaleDateString()}.</p>
      </> : <EmptyState title="Add payout details when ready" action={<Link className="text-link" href="#settings" onClick={(event) => { event.preventDefault(); document.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="false"]')?.click(); }}>Set up payee details <ArrowRight size={14} /></Link>}>Contributions stay in the fund until the payout account is verified.</EmptyState>}
      <div className="divider" />
      <h3 style={{ margin: "0 0 14px", fontSize: 13 }}>What’s happening</h3>
      <div className="list-row"><span className="list-row-main"><strong>Confirmed payments</strong><small>Successful online contributions</small></span><span className="list-row-end"><strong>{overview.confirmedCount}</strong></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Pledges</strong><small>Promises not yet paid</small></span><span className="list-row-end"><strong>{overview.pledgedCount}</strong></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Collaborators</strong><small>People helping you manage this fund</small></span><span className="list-row-end"><strong>{overview.collaborators.length}</strong></span></div>
    </section>
    <section className="card card-pad" style={{ gridColumn: "1 / -1" }}>
      <div className="card-title"><h2>Share a clear update</h2></div>
      <p className="card-subtitle">Let contributors know what has changed. Your update appears on the public fund page.</p>
      <button type="button" className="text-link" style={{ border: 0, background: "none", cursor: "pointer", padding: 0 }} onClick={onOpenUpdates}>Write a fund update <ArrowRight size={14} /></button>
    </section>
  </div>;
}

function ContributionsPanel({ items, currency, onExport, onReverse }: { items: Contribution[]; currency: string; onExport: () => void; onReverse: (item: Contribution) => void }) {
  return <section className="card card-pad">
    <div className="card-title"><div><h2>Contribution record</h2><p className="card-subtitle" style={{ margin: "5px 0 0" }}>Successful payments, pledges, and cash entries in one place.</p></div><Button variant="outline" onClick={onExport}><ArrowDownToLine size={14} /> Export CSV</Button></div>
    {!items.length ? <EmptyState title="No contributions yet">When someone contributes, their payment and receipt will appear here.</EmptyState> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Contributor</th><th>Amount</th><th>Record</th><th>When</th><th /></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><strong>{item.isAnonymous ? "Anonymous" : item.displayName || "Contributor"}</strong>{item.message && <small>{item.message}</small>}</td><td>{item.amountHidden ? "Hidden" : formatMoney(item.amountKobo, currency)}{item.feeKobo && !item.amountHidden && <small>Fee {formatMoney(item.feeKobo, currency)}</small>}</td><td><span className="fund-status">{item.source === "CASH_RECORDED" ? "Cash recorded" : item.status.toLowerCase()}</span><small>{item.receiptCode}</small></td><td>{item.paidAt ? new Date(item.paidAt).toLocaleDateString() : new Date(item.createdAt).toLocaleDateString()}</td><td>{item.source === "CASH_RECORDED" && item.status !== "REFUNDED" && <Button variant="quiet" onClick={() => onReverse(item)}>Reverse</Button>}</td></tr>)}</tbody></table></div>}
  </section>;
}

function LedgerPanel({ entries, currency }: { entries: LedgerEntry[]; currency: string }) {
  return <section className="card card-pad"><div className="card-title"><div><h2>Fund ledger</h2><p className="card-subtitle" style={{ margin: "5px 0 0" }}>A running record of contributions, payouts, fees, and adjustments.</p></div></div>
    {!entries.length ? <EmptyState title="The ledger is ready">Money movements will appear here as the fund is used.</EmptyState> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Entry</th><th>Note</th><th>Amount</th><th>Balance after</th><th>When</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td><strong>{entry.kind.replaceAll("_", " ").toLowerCase()}</strong><small>{entry.type.toLowerCase()}</small></td><td>{entry.note || "No note"}</td><td>{entry.type === "DEBIT" ? "−" : "+"}{formatMoney(entry.amountKobo, currency)}</td><td>{formatMoney(entry.balanceAfterKobo, currency)}</td><td>{new Date(entry.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}
  </section>;
}

function PeoplePanel({ flowId, slug, flowType, members, nudges, currency, addOpen, setAddOpen, reload, setNotice, setError }: {
  flowId: string; slug: string; flowType: Flow["type"]; members: Member[]; nudges: components["schemas"]["BulkNudgeItemDto"][]; currency: string; addOpen: boolean;
  setAddOpen: (open: boolean) => void; reload: () => void; setNotice: (message: string) => void; setError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [importToken, setImportToken] = useState("");
  const [importCount, setImportCount] = useState(0);
  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
  const [importConfirmOpen, setImportConfirmOpen] = useState(false);
  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      await api.post(`/flows/${flowId}/members`, {
        name: String(values.get("name") || "").trim(),
        contact: String(values.get("contact") || "").trim() || undefined,
        expectedCurrency: currency,
        shareKobo: values.get("share") ? toMinorUnits(String(values.get("share"))) : undefined,
      });
      setNotice("Person added to the split roster."); setAddOpen(false); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The person could not be added."); }
    finally { setBusy(false); }
  }
  async function nudge(memberId: string) {
    try {
      const result = await api.post<components["schemas"]["NudgeMemberResponseDto"]>(`/flows/${flowId}/members/${memberId}/nudge`);
      if (result.waMeUrl) window.open(result.waMeUrl, "_blank", "noopener,noreferrer");
      setNotice(result.nudged ? "Reminder prepared for this person." : "This person cannot be nudged just now.");
      reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "A reminder could not be prepared."); }
  }
  async function rotateToken(member: Member) {
    try {
      const result = await api.post<Member>(`/flows/${flowId}/members/${member.id}/rotate-token`);
      if (!result.personalToken) throw new Error("The new member link was not returned.");
      await navigator.clipboard.writeText(`${window.location.origin}/f/${slug}/m/${result.personalToken}`);
      setNotice("A fresh member link was created and copied.");
      reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "A member link could not be created."); }
  }
  async function saveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      await api.patch(`/flows/${flowId}/members/${editing.id}`, {
        name: String(values.get("name") || "").trim(),
        shareKobo: values.get("share") ? toMinorUnits(String(values.get("share"))) : undefined,
        excused: values.get("excused") === "on",
      });
      setNotice("Split roster updated."); setEditing(null); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "This person’s share could not be updated."); }
    finally { setBusy(false); }
  }
  async function removeMember(member: Member) {
    setBusy(true);
    try {
      await api.delete(`/flows/${flowId}/members/${member.id}`);
      setRemoveTarget(null);
      setNotice(`${member.name} was removed from the roster.`); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "This person could not be removed."); }
    finally { setBusy(false); }
  }
  async function addFromList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const lines = bulkText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) return setError("Add at least one person to the list.");
    setBusy(true); setError("");
    let created = 0;
    try {
      await api.post(`/flows/${flowId}/members/parse-list`, { text: bulkText, requireShare: flowType === "SPLIT" });
      const rows = lines.map((line) => line.split(/[,\t]/).map((part) => part.trim().replace(/^"|"$/g, "")));
      const malformed = rows.find((row) => !row[0] || (flowType === "SPLIT" && !row[2]));
      if (malformed) throw new Error(flowType === "SPLIT" ? "Each split fund row needs a name, contact, and share amount separated by commas." : "Each row needs a name, with optional contact details after a comma.");
      for (const [name, contact, amount] of rows) {
        await api.post(`/flows/${flowId}/members`, {
          name,
          contact: contact || undefined,
          expectedCurrency: currency,
          shareKobo: amount ? toMinorUnits(amount) : undefined,
        });
        created += 1;
      }
      setNotice(`${created} people added to the roster.`);
      setBulkText(""); setBulkOpen(false); reload();
    } catch (reason) { setError(`${created ? `Added ${created} of ${lines.length} people. ` : ""}${reason instanceof Error ? reason.message : "The list could not be added."}`); }
    finally { setBusy(false); }
  }
  async function validateCsv() {
    setBusy(true); setError(""); setImportToken("");
    try {
      const result = await api.post<unknown>(`/flows/${flowId}/members/csv-validate`, { text: bulkText, requireShare: flowType === "SPLIT" });
      const token = typeof result === "object" && result !== null && "importToken" in result && typeof result.importToken === "string" ? result.importToken : "";
      if (!token) throw new Error("The server did not return an import token. Try the paste-list option instead.");
      setImportToken(token);
      setImportCount(bulkText.split(/\r?\n/).filter((line) => line.trim()).length);
      setNotice("The CSV is checked. Review the row count, then import it.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The CSV could not be checked."); }
    finally { setBusy(false); }
  }
  async function commitCsv() {
    if (!importToken) return;
    setBusy(true); setError("");
    try {
      await api.post(`/flows/${flowId}/members/csv-commit`, { importToken });
      setImportConfirmOpen(false);
      setNotice(`${importCount} people imported.`);
      setImportToken(""); setImportCount(0); setBulkText(""); setBulkOpen(false); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The checked CSV could not be imported."); }
    finally { setBusy(false); }
  }
  const eligible = nudges.filter((item) => item.eligible).length;
  return <section className="card card-pad">
    <div className="card-title"><div><h2>People and shares</h2><p className="card-subtitle" style={{ margin: "5px 0 0" }}>Keep a clear view of each person’s share and payment.</p></div><div className="action-row"><Button variant="outline" onClick={() => setBulkOpen(!bulkOpen)}>Paste or import a list</Button><Button onClick={() => setAddOpen(!addOpen)}><UserRoundPlus size={15} /> Add person</Button></div></div>
    {bulkOpen && <div className="card card-pad" style={{ marginBottom: 20, boxShadow: "none" }}><div className="card-title"><h3>Add a list</h3></div><p className="card-subtitle">One person per line. For a split fund, use name, contact, share amount on each line. Check a CSV first if you need to import it in one step.</p><form className="form-stack" onSubmit={(event) => void addFromList(event)}><Field label="People" name="bulkText" as="textarea" value={bulkText} onChange={setBulkText} placeholder={flowType === "SPLIT" ? "Ama, ama@example.com, 75.00\nKojo, +233000000000, 75.00" : "Ama, ama@example.com\nKojo, +233000000000"} rows={5} /><div className="action-row"><Button type="button" variant="outline" disabled={busy || !bulkText.trim()} onClick={() => void validateCsv()}>Check CSV</Button><Button type="submit" variant="outline" disabled={busy || !bulkText.trim()}>Add pasted list</Button>{importToken && <Button type="button" disabled={busy} onClick={() => setImportConfirmOpen(true)}>Import {importCount} rows</Button>}</div></form></div>}
    {addOpen && <form className="content-grid two" style={{ marginBottom: 22 }} onSubmit={(event) => void addMember(event)}><Field label="Name" name="name" placeholder="Full name" required /><Field label="Contact (optional)" name="contact" placeholder="Phone or email" /><Field label={`Share amount (${currency})`} name="share" type="number" placeholder="0.00" /><div style={{ display: "flex", alignItems: "end" }}><Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add to roster"}</Button></div></form>}
    {editing && <form className="card card-pad form-stack" style={{ marginBottom: 20, boxShadow: "none" }} onSubmit={(event) => void saveMember(event)}><div className="card-title"><h3>Edit {editing.name}</h3><Button variant="quiet" onClick={() => setEditing(null)}>Cancel</Button></div><Field label="Name" name="name" value={editing.name} onChange={(value) => setEditing((current) => current ? { ...current, name: value } : current)} required /><Field label={`Share amount (${currency})`} name="share" type="number" value={editing.shareKobo ? fromMinorUnits(editing.shareKobo) : ""} onChange={(value) => setEditing((current) => current ? { ...current, shareKobo: value ? toMinorUnits(value) : undefined } : current)} /><label className="choice-option"><input name="excused" type="checkbox" defaultChecked={editing.status === "EXCUSED"} /><span>Excuse this person from the split</span></label><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save roster changes"}</Button></form>}
    {members.length ? <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Name</th><th>Share</th><th>Paid</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead><tbody>{members.map((member) => {
      const share = BigInt(member.shareKobo || "0");
      const paid = BigInt(member.paidKobo || "0");
      const owing = share > paid ? share - paid : 0n;
      const nudgeData = nudges.find((item) => item.memberId === member.id);
      return <tr key={member.id}><td><strong>{member.name}</strong>{member.contact && <small>{member.contact}</small>}</td><td>{member.shareKobo ? formatMoney(member.shareKobo, currency) : "Not set"}</td><td>{formatMoney(member.paidKobo, currency)}</td><td>{formatMoney(owing, currency)}</td><td>{member.status.toLowerCase()}</td><td><div className="action-row">{nudgeData?.eligible && <Button variant="outline" onClick={() => void nudge(member.id)}><Bell size={13} /> Nudge</Button>}<Button variant="quiet" onClick={() => void rotateToken(member)}>New link</Button><Button variant="quiet" onClick={() => setEditing(member)}>Edit</Button><Button variant="quiet" onClick={() => setRemoveTarget(member)}>Remove</Button></div></td></tr>;
    })}</tbody></table></div> : <EmptyState title="Add people to your split roster">Add names and shares. Each person gets a private link to check what they owe.</EmptyState>}
    {!!members.length && <div className="form-actions"><span className="text-muted text-small">{eligible} {eligible === 1 ? "person is" : "people are"} ready for a reminder.</span><Button variant="quiet" onClick={async () => {
      try {
        const result = await api.get<components["schemas"]["BulkNudgeItemDto"][]>(`/flows/${flowId}/members/nudge-list`);
        const links = result.filter((item) => item.eligible && item.waMeUrl).map((item) => item.waMeUrl);
        if (links.length) window.open(links[0], "_blank", "noopener,noreferrer");
        setNotice("The reminder list is up to date.");
      } catch (reason) { setError(reason instanceof Error ? reason.message : "The reminder list could not be loaded."); }
    }}>Check reminder list</Button></div>}
    {removeTarget && (
      <ConfirmModal
        title={`Remove ${removeTarget.name}?`}
        message="They will be removed from this split roster and their personal payment link will stop working."
        confirmLabel="Remove person"
        cancelLabel="Keep on roster"
        tone="danger"
        busy={busy}
        onConfirm={() => void removeMember(removeTarget)}
        onCancel={() => setRemoveTarget(null)}
      />
    )}
    {importConfirmOpen && (
      <ConfirmModal
        title={`Import ${importCount} people?`}
        message="Each person will be added to this split roster with their share amount."
        confirmLabel={`Import ${importCount} people`}
        cancelLabel="Cancel"
        busy={busy}
        onConfirm={() => void commitCsv()}
        onCancel={() => setImportConfirmOpen(false)}
      />
    )}
  </section>;
}

function PledgesPanel({ items, currency, reload }: { items: Pledge[]; currency: string; reload: () => void }) {
  const [error, setError] = useState("");
  async function updateStatus(id: string, status: "OPEN" | "FULFILLED" | "LAPSED") {
    setError("");
    try { await api.patch(`/flows/${items[0]?.flowId}/pledges/${id}`, { status }); reload(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Pledge status could not be updated."); }
  }
  return <section className="card card-pad"><div className="card-title"><h2>Pledges</h2><span className="text-muted text-small">{items.length} recorded</span></div>{error && <Notice tone="error">{error}</Notice>}
    {!items.length ? <EmptyState title="No pledges yet">People can leave a promise to contribute by the date they choose.</EmptyState> : items.map((pledge) => <div className="list-row" key={pledge.id}><span className="list-row-main"><strong>{pledge.name}</strong><small>{pledge.contact} · promised for {new Date(pledge.promisedFor).toLocaleDateString()}</small></span><span className="list-row-end"><strong>{formatMoney(pledge.amountKobo, currency)}</strong><small>{pledge.status.toLowerCase()}</small></span><div className="segmented">{(["OPEN", "FULFILLED", "LAPSED"] as const).map((status) => <button key={status} className={pledge.status === status ? "active" : ""} onClick={() => void updateStatus(pledge.id, status)}>{status.toLowerCase()}</button>)}</div></div>)}
  </section>;
}

function PayoutPanel({ flowId, data, currency, setNotice, setError, reload }: { flowId: string; data: PayoutOverview | null; currency: string; setNotice: (message: string) => void; setError: (message: string) => void; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState("");
  async function request(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      await api.post(`/flows/${flowId}/payouts`, {
        amountKobo: toMinorUnits(String(values.get("amount") || "")),
        purpose: String(values.get("purpose") || "").trim(),
        payoutPin: String(values.get("pin") || ""),
        scheduledFor: values.get("scheduledFor") ? new Date(String(values.get("scheduledFor"))).toISOString() : undefined,
      });
      setNotice("Payout request submitted. You can follow its status here."); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Payout could not be requested."); }
    finally { setBusy(false); }
  }
  async function payoutAction(payoutId: string, action: "cosign" | "execute" | "recover") {
    setError(""); setBusy(true);
    try {
      await api.post(`/flows/${flowId}/payouts/${payoutId}/${action}`, action === "execute" ? { payoutPin: pin } : undefined);
      setNotice(action === "recover" ? "Payout recovery check started." : `Payout ${action === "cosign" ? "cosigned" : "execution started"}.`);
      reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Payout action could not be completed."); }
    finally { setBusy(false); }
  }
  return <div className="content-grid two">
    <section className="card card-pad"><div className="card-title"><h2>Request a payout</h2></div>
      <div className="fee-live"><div className="fee-line"><span>Available to disburse</span><strong>{data ? formatMoney(data.availableToDisburseKobo, currency) : "Not available"}</strong></div><div className="fee-line"><span>Verification level</span><strong>{data?.ownerKycTier?.replace("TIER_", "Tier ") || "Not available"}</strong></div><div className="fee-line"><span>Payout PIN</span><strong>{data?.hasPayoutPin ? "Ready" : "Set up first"}</strong></div></div>
      {!data?.hasPayoutPin && <div style={{ marginTop: 14 }}><Notice>Set a payout PIN in <Link className="text-link" href="/app/account">account settings</Link> before requesting a payout.</Notice></div>}
      {!data?.payee && <div style={{ marginTop: 12 }}><Notice>Add verified bank or mobile money details in fund settings before requesting a payout.</Notice></div>}
      <form className="form-stack" style={{ marginTop: 20 }} onSubmit={(event) => void request(event)}>
        <Field label={`Amount (${currency})`} name="amount" type="number" required min="1" placeholder="0.00" />
        <Field label="What is the payout for?" name="purpose" required placeholder="e.g. Clinic payment" />
        <Field label="Payout PIN" name="pin" type="password" required value={pin} onChange={setPin} />
        <Field label="Schedule for later (optional)" name="scheduledFor" type="datetime-local" />
        <Button type="submit" disabled={busy || !data?.hasPayoutPin || !data?.payee}>{busy ? "Submitting…" : "Request payout"}</Button>
      </form>
    </section>
    <section className="card card-pad"><div className="card-title"><h2>Payout history</h2><Button variant="quiet" onClick={reload}><RefreshCw size={14} /> Refresh</Button></div>
      {!data?.payouts.length ? <EmptyState title="No payouts yet">When you request a payout, its approval and transfer status will show here.</EmptyState> : data.payouts.map((payout) => <div className="list-row" key={payout.id}><span className="list-row-main"><strong>{payout.purpose}</strong><small>{new Date(payout.createdAt).toLocaleDateString()} · {payout.status.toLowerCase().replaceAll("_", " ")}</small></span><span className="list-row-end"><strong>{formatMoney(payout.amountKobo, currency)}</strong><small>{payout.sagaState?.toLowerCase().replaceAll("_", " ")}</small></span><div className="action-row">{payout.status === "AWAITING_COSIGN" && <Button variant="outline" onClick={() => void payoutAction(payout.id, "cosign")}>Cosign</Button>}{payout.status === "APPROVED" && <Button onClick={() => void payoutAction(payout.id, "execute")}>Execute</Button>}{["PROCESSING", "FAILED"].includes(payout.status) && <Button variant="outline" onClick={() => void payoutAction(payout.id, "recover")}>Check status</Button>}</div></div>)}
    </section>
  </div>;
}

function UpdatesPanel({ flowId, items, reload }: { flowId: string; items: Update[]; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function addUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      await api.post(`/flows/${flowId}/updates`, { body: String(values.get("body") || "").trim(), notifyContributors: values.get("notify") === "on" });
      event.currentTarget.reset(); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Your update could not be posted."); }
    finally { setBusy(false); }
  }
  async function removeUpdate(updateId: string) {
    try { await api.delete(`/flows/${flowId}/updates/${updateId}`); reload(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The update could not be removed."); }
  }
  return <div className="content-grid two">
    <section className="card card-pad"><div className="card-title"><h2>Post an update</h2></div><p className="card-subtitle">Let contributors know what has changed. Keep it short and clear.</p>
      <form className="form-stack" onSubmit={(event) => void addUpdate(event)}><Field label="Your update" name="body" as="textarea" required placeholder="Tell people what is happening with the group fund…" /><label className="choice-option"><input name="notify" type="checkbox" /><span>Notify contributors by email</span></label>{error && <Notice tone="error">{error}</Notice>}<Button type="submit" disabled={busy}>{busy ? "Posting…" : "Post update"} <Send size={14} /></Button></form>
    </section>
    <section className="card card-pad"><div className="card-title"><h2>Fund updates</h2></div>{items.length ? items.map((item) => <article key={item.id} className="list-row" style={{ alignItems: "flex-start" }}><span className="list-row-main"><strong>{item.isSystem ? "Fund activity" : "From the organiser"}</strong><small>{new Date(item.createdAt).toLocaleDateString()}</small><p style={{ margin: "10px 0 0", color: "var(--ink-soft)", fontSize: 12, lineHeight: 1.7 }}>{item.body}</p></span>{!item.isSystem && <Button variant="quiet" onClick={() => void removeUpdate(item.id)}>Remove</Button>}</article>) : <EmptyState title="No updates yet">Updates you share with contributors will be listed here.</EmptyState>}</section>
  </div>;
}

function SharePanel({ data, copy }: { data: ShareKit | null; copy: (value: string) => void }) {
  if (!data) return <div className="card"><Loading /></div>;
  return <div className="content-grid two">
    <section className="card card-pad"><div className="card-title"><h2>Share your group fund</h2></div><p className="card-subtitle">Send one link. People can read the details and choose how to contribute.</p>
      <div className="fee-live"><div className="list-row"><span className="list-row-main"><strong>Public fund link</strong><small>{data.publicUrl}</small></span><Button variant="outline" onClick={() => copy(data.publicUrl)}><Copy size={14} /> Copy</Button></div></div>
      <div className="share-actions" style={{ marginTop: 17 }}><Button href={data.whatsappLink} variant="outline"><Share2 size={14} /> Share on WhatsApp</Button><Button href={data.flyerLink} variant="outline">Open flyer</Button><Button variant="quiet" onClick={() => copy(data.qrLink)}><Link2 size={14} /> Copy QR link</Button></div>
      <img className="share-qr" src={data.qrLink} alt={`QR code for ${data.title}`} />
      <p className="text-muted text-small" style={{ textAlign: "center" }}>Scan to open the fund page</p>
    </section>
    <section className="card card-pad"><div className="card-title"><h2>Suggested messages</h2></div><p className="card-subtitle">Choose a caption or make it your own.</p>{data.captions.map((caption) => <article key={caption.label} className="card" style={{ padding: 17, marginBottom: 10, boxShadow: "none" }}><div className="card-title" style={{ marginBottom: 8 }}><h3 style={{ fontSize: 13 }}>{caption.label}</h3><Button variant="quiet" onClick={() => copy(caption.text)}><Copy size={13} /> Copy</Button></div><p style={{ margin: 0, color: "var(--ink-soft)", fontSize: 11, lineHeight: 1.7 }}>{caption.text}</p></article>)}</section>
  </div>;
}

function SettingsPanel({ flow, team, documents, currentPayee, inviteOpen, setInviteOpen, uploadOpen, setUploadOpen, reload, setNotice, setError }: {
  flow: Flow; team: components["schemas"]["FlowCollaboratorDto"][]; documents: unknown[]; currentPayee: components["schemas"]["PayeeResponseDto"] | null;
  inviteOpen: boolean; setInviteOpen: (value: boolean) => void; uploadOpen: boolean; setUploadOpen: (value: boolean) => void;
  reload: () => void; setNotice: (message: string) => void; setError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [rail, setRail] = useState<"BANK_ACCOUNT" | "MOBILE_MONEY">("BANK_ACCOUNT");
  const [country, setCountry] = useState("NG");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [payee, setPayee] = useState<components["schemas"]["PayeeResponseDto"] | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [visibility, setVisibility] = useState<string>(flow.ledgerVisibility);
  const [role, setRole] = useState("CO_ORGANISER");
  const [documentKind, setDocumentKind] = useState("PROOF");
  const [directory, setDirectory] = useState<Institution[]>([]);
  const [title, setTitle] = useState(flow.title);
  const [story, setStory] = useState(flow.story);
  const [target, setTarget] = useState(flow.targetKobo ? fromMinorUnits(flow.targetKobo) : "");
  const [coverImageUrl, setCoverImageUrl] = useState(flow.coverImageUrl || "");
  const [galleryUrls, setGalleryUrls] = useState(flow.galleryUrls.join("\n"));

  useEffect(() => {
    let active = true;
    setBankCode("");
    const path = rail === "BANK_ACCOUNT" ? "/payees/banks" : "/payees/mobile-money";
    api.get<Institution[]>(path, { countryCode: country })
      .then((items) => {
        if (!active) return;
        setDirectory(items);
        setBankCode(items[0]?.code || "");
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "The payment directory could not be loaded.");
      });
    return () => { active = false; };
  }, [rail, country, setError]);

  async function savePrivacy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      await api.patch(`/flows/${flow.id}`, {
        ledgerVisibility: visibility,
        showRoster: values.get("roster") === "on",
        showMessages: values.get("messages") === "on",
      });
      setNotice("Privacy settings saved."); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Settings could not be saved."); }
    finally { setBusy(false); }
  }

  async function saveFundDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await api.patch(`/flows/${flow.id}`, {
        title: title.trim(),
        story: story.trim(),
        targetKobo: target ? toMinorUnits(target) : undefined,
        coverImageUrl: coverImageUrl.trim() || undefined,
        galleryUrls: galleryUrls.split(/[\n,]/).map((url) => url.trim()).filter(Boolean),
      });
      setNotice("Fund details saved."); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Fund details could not be saved."); }
    finally { setBusy(false); }
  }

  async function resolvePayee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setPayee(null);
    try {
      const result = await api.post<components["schemas"]["PayeeResponseDto"]>(`/flows/${flow.id}/payee/resolve`, {
        rail, countryCode: country, currency: flow.currency, bankCode, accountNumber,
      });
      setPayee(result); setNotice(`Account name resolved as ${result.resolvedName}.`);
      reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Account details could not be verified."); }
    finally { setBusy(false); }
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = new FormData(event.currentTarget);
    try {
      await api.post(`/flows/${flow.id}/collaborators`, { email: String(values.get("email")), role });
      setNotice("Collaborator invitation sent."); setInviteOpen(false); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Invitation could not be sent."); }
    finally { setBusy(false); }
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile) return setError("Choose a file before uploading.");
    setBusy(true); setError("");
    try {
      const kind = documentKind;
      const signed = await api.post<SignedUpload>(`/flows/${flow.id}/documents/sign-upload`, {
        kind, mimeType: selectedFile.type || "application/octet-stream", sizeBytes: selectedFile.size,
      });
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("api_key", signed.apiKey);
      formData.append("timestamp", String(signed.timestamp));
      formData.append("signature", signed.signature);
      formData.append("folder", signed.folder);
      const cloudinary = await fetch(`https://api.cloudinary.com/v1_1/${signed.cloudName}/${signed.deliveryType}/upload`, { method: "POST", body: formData });
      if (!cloudinary.ok) throw new Error("The file could not be uploaded. Try again with a smaller file.");
      const uploaded = await cloudinary.json() as { public_id: string };
      await api.post<Document>(`/flows/${flow.id}/documents`, {
        kind, cloudinaryId: uploaded.public_id, visibility: "REVIEWERS_ONLY", mimeType: selectedFile.type, sizeBytes: selectedFile.size,
      });
      setNotice("Document uploaded and added to the fund record."); setUploadOpen(false); setSelectedFile(null); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The document could not be uploaded."); }
    finally { setBusy(false); }
  }

  async function removeCollaborator(collaboratorId: string) {
    try { await api.delete(`/flows/${flow.id}/collaborators/${collaboratorId}`); setNotice("Collaborator removed."); reload(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Collaborator could not be removed."); }
  }

  async function changeCollaboratorRole(member: components["schemas"]["FlowCollaboratorDto"], nextRole: string) {
    try {
      await api.patch(`/flows/${flow.id}/collaborators/${member.id}`, { role: nextRole });
      setNotice("Collaborator access updated."); reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Collaborator access could not be changed."); }
  }

  const bankOptions = directory.map((bank) => ({ value: bank.code, label: bank.name }));
  return <div id="settings" className="content-grid two">
    <section className="card card-pad">
      <div className="card-title"><h2>Fund details</h2></div>
      <form className="form-stack" onSubmit={(event) => void saveFundDetails(event)}>
        <Field label="Fund name" name="title" value={title} onChange={setTitle} required />
        <Field label="Story" name="story" value={story} onChange={setStory} as="textarea" />
        <Field label={`Goal (${flow.currency})`} name="target" type="number" value={target} onChange={setTarget} min="1" />
        <Field label="Cover image link" name="coverImageUrl" type="url" value={coverImageUrl} onChange={setCoverImageUrl} placeholder="https://…" />
        <Field label="More image links" name="galleryUrls" as="textarea" value={galleryUrls} onChange={setGalleryUrls} placeholder="One hosted image link per line" rows={2} />
        <Button type="submit" disabled={busy}>Save fund details</Button>
      </form>
      <div className="divider" />
      <div className="card-title"><h2>Privacy</h2></div>
      <form className="form-stack" onSubmit={(event) => void savePrivacy(event)}>
        <SelectField label="Public record" name="visibility" value={visibility} onChange={setVisibility} options={[{ value: "FULL", label: "Names and amounts" }, { value: "NAMES_ONLY", label: "Names, not amounts" }, { value: "AMOUNTS_ONLY", label: "Amounts, not names" }, { value: "TOTALS_ONLY", label: "Totals only" }]} />
        <CheckboxField name="roster" label="Show the split roster" defaultChecked={flow.showRoster} />
        <CheckboxField name="messages" label="Show contributor messages" defaultChecked={flow.showMessages} />
        <Button type="submit" disabled={busy}>Save privacy settings</Button>
      </form>
      <div className="divider" />
      <div className="card-title"><h2>Payee account</h2></div>
      <p className="card-subtitle">We check the account name before saving it. The account number stays masked in shared views.</p>
      <form className="form-stack" onSubmit={(event) => void resolvePayee(event)}>
        <SelectField label="Payment rail" name="rail" value={rail} onChange={(value) => setRail(value as typeof rail)} options={[{ value: "BANK_ACCOUNT", label: "Bank account" }, { value: "MOBILE_MONEY", label: "Mobile money" }]} />
        <SelectField label="Country" name="country" value={country} onChange={setCountry} options={[{ value: "NG", label: "Nigeria" }, { value: "GH", label: "Ghana" }, { value: "KE", label: "Kenya" }]} />
        {directory.length ? <SelectField label={rail === "BANK_ACCOUNT" ? "Bank" : "Mobile money provider"} name="bankCode" value={bankCode || directory[0].code} onChange={setBankCode} options={bankOptions} /> : <Field label={rail === "BANK_ACCOUNT" ? "Bank code" : "Mobile money provider code"} name="bankCode" placeholder="Select your provider" value={bankCode} onChange={setBankCode} />}
        <Field label="Account number" name="accountNumber" value={accountNumber} onChange={setAccountNumber} required placeholder="Enter account number" />
        <Button type="submit" disabled={busy || !bankCode || !accountNumber}>{busy ? "Checking account…" : "Verify and save account"} <Check size={14} /></Button>
      </form>
      {currentPayee && <div style={{ marginTop: 16 }} className="notice notice-success"><Check size={15} /> Current payee: {currentPayee.resolvedName} · {currentPayee.accountMasked}</div>}
      {payee && <div style={{ marginTop: 16 }} className="notice notice-success"><Check size={15} /> {payee.resolvedName} · {payee.accountMasked}</div>}
    </section>
    <div className="content-grid">
      <section className="card card-pad">
        <div className="card-title"><h2>Collaborators</h2><Button variant="outline" onClick={() => setInviteOpen(!inviteOpen)}><Plus size={14} /> Invite</Button></div>
        {inviteOpen && <form className="form-stack" style={{ marginBottom: 16 }} onSubmit={(event) => void invite(event)}><Field label="Email address" name="email" type="email" required placeholder="colleague@example.com" /><SelectField label="Permission" name="role" value={role} onChange={setRole} options={[{ value: "CO_ORGANISER", label: "Co-organiser" }, { value: "CO_SIGNER", label: "Co-signer for payouts" }]} /><Button type="submit" disabled={busy}>Send invitation</Button></form>}
        {team.length ? team.map((member) => <div className="list-row" key={member.id}><span className="list-row-main"><strong>{member.inviteEmail}</strong><small>{member.acceptedAt ? "Joined" : "Invitation pending"}</small></span><SelectField label="Permission" name={`role-${member.id}`} value={member.role === "CO_SIGNER" ? "CO_SIGNER" : "CO_ORGANISER"} onChange={(value) => void changeCollaboratorRole(member, value)} options={[{ value: "CO_ORGANISER", label: "Co-organiser" }, { value: "CO_SIGNER", label: "Co-signer" }]} /><Button variant="quiet" onClick={() => void removeCollaborator(member.id)}>Remove</Button></div>) : <p className="text-muted text-small">You are the only organiser for now.</p>}
      </section>
      <section className="card card-pad">
        <div className="card-title"><h2>Fund documents</h2><Button variant="outline" onClick={() => setUploadOpen(!uploadOpen)}><FileUp size={14} /> Upload</Button></div>
        <p className="card-subtitle">Add receipts or invoices for your payout record.</p>
        {uploadOpen && <form className="form-stack" style={{ marginBottom: 15 }} onSubmit={(event) => void uploadDocument(event)}><SelectField label="Document type" name="kind" value={documentKind} onChange={setDocumentKind} options={[{ value: "PROOF", label: "Proof of payment" }, { value: "INVOICE", label: "Invoice" }, { value: "RECEIPT", label: "Receipt" }]} /><label className="field"><span className="field-label">Choose a file</span><input type="file" accept="image/*,.pdf" onChange={(event) => setSelectedFile(event.target.files?.[0] || null)} required /></label><Button type="submit" disabled={busy || !selectedFile}>{busy ? "Uploading…" : "Upload document"}</Button></form>}
        <p className="text-muted text-small">{documents.length} document{documents.length === 1 ? "" : "s"} attached to this group fund.</p>
      </section>
    </div>
  </div>;
}
