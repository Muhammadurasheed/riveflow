"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LockKeyhole, Plus, ShieldCheck } from "lucide-react";
import { AppShell, Button, EmptyState, Loading, Notice, SelectField } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Flow = components["schemas"]["FlowResponseDto"];
type Profile = components["schemas"]["UserProfileDto"];
type PayoutOverview = components["schemas"]["FlowPayoutsOverviewDto"];

export default function OrganiserPayoutsHubPage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [flows, setFlows] = useState<Flow[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [selectedFlowId, setSelectedFlowId] = useState("");
  const [payoutData, setPayoutData] = useState<PayoutOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [payoutLoading, setPayoutLoading] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [flowList, userProfile] = await Promise.all([
        api.get<Flow[]>("/flows"),
        api.get<Profile>("/users/me"),
      ]);
      setFlows(flowList);
      setProfile(userProfile);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load payout balances.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ready && !user) router.replace("/auth?returnTo=/app/payouts");
    if (ready && user) void loadData();
  }, [ready, user, router, loadData]);

  const activeOrEndedFlows = useMemo(
    () => flows.filter((f) => f.status !== "DRAFT"),
    [flows],
  );

  const effectiveFlowId = useMemo(() => {
    if (selectedFlowId && activeOrEndedFlows.some((f) => f.id === selectedFlowId)) {
      return selectedFlowId;
    }
    return activeOrEndedFlows[0]?.id ?? "";
  }, [activeOrEndedFlows, selectedFlowId]);

  const selectedFlow = activeOrEndedFlows.find((f) => f.id === effectiveFlowId) ?? null;

  useEffect(() => {
    if (!effectiveFlowId) {
      setPayoutData(null);
      return;
    }
    setPayoutLoading(true);
    api
      .get<PayoutOverview>(`/flows/${effectiveFlowId}/payouts`)
      .then(setPayoutData)
      .catch(() => setPayoutData(null))
      .finally(() => setPayoutLoading(false));
  }, [effectiveFlowId]);

  const totals = useMemo(() => {
    let availableNgn = 0n;
    let releasedNgn = 0n;
    let pendingNgn = 0n;

    for (const f of activeOrEndedFlows) {
      if (f.currency !== "NGN") continue;
      const raised = BigInt(f.raisedKobo || "0");
      const settled = BigInt(f.settledAvailableKobo || "0");
      const released = BigInt(f.releasedKobo || "0");
      const avail = settled > released ? settled - released : 0n;
      const pend = raised > settled ? raised - settled : 0n;
      availableNgn += avail;
      releasedNgn += released;
      pendingNgn += pend;
    }
    return { availableNgn, releasedNgn, pendingNgn };
  }, [activeOrEndedFlows]);

  if (!ready || !user) return null;

  return (
    <AppShell backHref="/app" title="Payouts">
      <div className="page-stack">
        <div className="page-intro" style={{ marginBottom: 0 }}>
          <div>
            <p style={{ margin: 0 }}>
              Withdraw settled funds directly to each fund&apos;s verified bank or mobile money account.
            </p>
          </div>
          <div className="action-row">
            <Button href="/app/account" variant="outline">
              <LockKeyhole size={15} />
              {profile?.hasPayoutPin ? "Manage Payout PIN" : "Set Payout PIN"}
            </Button>
            <Button href="/app/verify" variant="outline">
              <ShieldCheck size={15} />
              {(profile?.kycTier ?? "TIER_0").replace("_", " ")}
            </Button>
            <Button href="/app/new">
              <Plus size={15} /> New fund
            </Button>
          </div>
        </div>

        {profile && !profile.hasPayoutPin && (
          <Notice>
            <LockKeyhole size={16} />
            <span>
              <strong>Set your Payout PIN before withdrawing.</strong>{" "}
              <Link href="/app/account" className="text-link">Set PIN in Account <ArrowRight size={13} /></Link>
            </span>
          </Notice>
        )}

        {error && <Notice tone="error">{error}</Notice>}

        {loading ? (
          <Loading label="Loading your payouts" />
        ) : activeOrEndedFlows.length === 0 ? (
          <EmptyState
            title="No published funds ready for payouts"
            action={<Button href="/app/new">Create a fund</Button>}
          >
            Publish a fund and verify its recipient bank account to unlock payouts.
          </EmptyState>
        ) : (
          <>
            <div className="content-grid three">
              <article className="card metric-card">
                <div className="metric-label">Available to disburse (NGN)</div>
                <div className="metric-value">{formatMoney(totals.availableNgn.toString(), "NGN")}</div>
                <div className="metric-caption">Settled funds across active NGN funds</div>
              </article>
              <article className="card metric-card">
                <div className="metric-label">Pending settlement (T+1)</div>
                <div className="metric-value">{formatMoney(totals.pendingNgn.toString(), "NGN")}</div>
                <div className="metric-caption">Clears once card settlement completes</div>
              </article>
              <article className="card metric-card">
                <div className="metric-label">Total disbursed (NGN)</div>
                <div className="metric-value">{formatMoney(totals.releasedNgn.toString(), "NGN")}</div>
                <div className="metric-caption">Completed payouts on ledger</div>
              </article>
            </div>

            <section className="card card-pad">
              <div className="content-grid two" style={{ alignItems: "end" }}>
                <SelectField
                  label="Select fund to manage payouts"
                  name="selectedFlowId"
                  value={effectiveFlowId}
                  onChange={setSelectedFlowId}
                  options={activeOrEndedFlows.map((f) => ({
                    value: f.id,
                    label: `${f.title} (${f.currency} · ${f.status.toLowerCase()})`,
                  }))}
                />
                {selectedFlow && (
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <Link href={`/app/f/${selectedFlow.id}`} className="text-link">
                      Open full fund dashboard <ArrowRight size={14} />
                    </Link>
                  </div>
                )}
              </div>

              <div className="divider" />

              {payoutLoading ? (
                <Loading label="Loading payout history" />
              ) : payoutData && payoutData.payouts.length > 0 ? (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Purpose</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payoutData.payouts.map((item) => (
                        <tr key={item.id}>
                          <td><strong>{item.purpose}</strong></td>
                          <td>{formatMoney(item.amountKobo, selectedFlow?.currency || "NGN")}</td>
                          <td><span className="badge-pill">{item.status.toLowerCase().replaceAll("_", " ")}</span></td>
                          <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  title="No payouts requested for this fund yet"
                  action={selectedFlow ? <Button href={`/app/f/${selectedFlow.id}`}>Request payout in fund</Button> : undefined}
                >
                  Open the fund dashboard to verify your destination account and request a payout.
                </EmptyState>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
