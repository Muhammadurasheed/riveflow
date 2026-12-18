"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, WalletCards } from "lucide-react";
import { AppShell, Button, EmptyState, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/money";
import type { components } from "@/lib/api/schema";
import { useRouter } from "next/navigation";

type Flow = components["schemas"]["FlowResponseDto"];
type Filter = "ALL" | "ACTIVE" | "DRAFT" | "CLOSED";

function categoryName(category: string) {
  return category.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [flows, setFlows] = useState<Flow[]>([]);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadFunds = useCallback(async () => {
    setError("");
    try {
      const [list] = await Promise.all([
        api.get<Flow[]>("/flows"),
        api.get<components["schemas"]["UserProfileDto"]>("/users/me"),
      ]);
      setFlows(list);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your group funds could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ready && !user) router.replace("/auth");
    if (ready && user) void loadFunds();
  }, [ready, user, router, loadFunds]);

  const visible = useMemo(() => filter === "ALL" ? flows : flows.filter((flow) => flow.status === filter), [flows, filter]);
  const raised = flows.reduce((total, flow) => total + BigInt(flow.raisedKobo || "0"), 0n).toString();
  const activeCount = flows.filter((flow) => flow.status === "ACTIVE").length;
  const totalContributions = flows.reduce((count, flow) => count + (flow.firstPaymentAt ? 1 : 0), 0);

  if (!ready || !user) return null;
  return (
    <AppShell>
      <div className="page-intro">
        <div><h1>Good morning{user.displayName ? `, ${user.displayName.split(" ")[0]}` : ""}.</h1><p>Your group funds and the records that go with them.</p></div>
        <Button href="/app/new"><Plus size={17} /> Start a fund</Button>
      </div>
      {error && <div style={{ marginBottom: 18 }}><Notice tone="error">{error} <button className="text-link" onClick={() => void loadFunds()} style={{ border: 0, background: "none", cursor: "pointer" }}>Try again</button></Notice></div>}
      <div className="content-grid three" style={{ marginBottom: 26 }}>
        <article className="card metric-card"><div className="metric-label">Across your group funds</div><div className="metric-value">{formatMoney(raised)}</div><div className="metric-caption">Total recorded contributions</div></article>
        <article className="card metric-card"><div className="metric-label">Open funds</div><div className="metric-value">{activeCount}</div><div className="metric-caption">People can still contribute</div></article>
        <article className="card metric-card"><div className="metric-label">Group funds</div><div className="metric-value">{flows.length}</div><div className="metric-caption">Including drafts and closed funds</div></article>
      </div>
      <div className="card card-pad">
        <div className="card-title"><div><h2>Your group funds</h2><p className="card-subtitle" style={{ margin: "5px 0 0" }}>Choose a fund to see its contributions, updates, and payout record.</p></div><WalletCards size={20} className="text-muted" /></div>
        <div className="filter-row">{(["ALL", "ACTIVE", "DRAFT", "CLOSED"] as Filter[]).map((value) => <button key={value} className={`filter-button ${filter === value ? "active" : ""}`} onClick={() => setFilter(value)}>{value === "ALL" ? "All funds" : value.charAt(0) + value.slice(1).toLowerCase()}</button>)}</div>
        {loading ? <Loading label="Loading your group funds" /> : visible.length ? (
          <div className="fund-list">{visible.map((flow) => {
            const goal = flow.targetKobo ? formatMoney(flow.targetKobo, flow.currency) : "No goal";
            return <Link href={`/app/f/${flow.id}`} className="fund-row" key={flow.id}>
              <span className="fund-avatar">{flow.title.slice(0, 1).toUpperCase()}</span>
              <span className="fund-row-main"><h3>{flow.title}</h3><p>{categoryName(flow.category)} · {flow.type === "SPLIT" ? "Split fund" : "Group fund"}</p><span className={`fund-status status-${flow.status.toLowerCase()}`}>{flow.status.toLowerCase().replace("_", " ")}</span></span>
              <span className="fund-row-amount"><strong>{formatMoney(flow.raisedKobo, flow.currency)}</strong><span>of {goal}</span></span>
              <ArrowRight size={16} className="text-muted" />
            </Link>;
          })}</div>
        ) : flows.length ? <EmptyState title="No funds in this view" action={<Button variant="outline" onClick={() => setFilter("ALL")}>Show all funds</Button>}>Try another status filter to see your other funds.</EmptyState> : <EmptyState title="Start your first group fund" action={<Button href="/app/new">Create a fund</Button>}>Give everyone one clear place to contribute and check the record.</EmptyState>}
      </div>
      <div className="form-actions"><Link href="/app/verify" className="text-link">Check your verification level <ArrowRight size={14} /></Link><span className="text-muted text-small">{totalContributions ? `${totalContributions} fund${totalContributions === 1 ? "" : "s"} with payments` : "You can set up your payout details when you are ready."}</span></div>
    </AppShell>
  );
}
