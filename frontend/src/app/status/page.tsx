"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { AppShell, Button, Loading, Notice } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type { components } from "@/lib/api/schema";

type Health = components["schemas"]["HealthResponseDto"];

export default function StatusPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const check = useCallback(async () => {
    setError("");
    try { setHealth(await api.get<Health>("/health", undefined, { auth: false })); }
    catch (reason) {
      setHealth(null);
      setError(reason instanceof ApiError && reason.status === 503 ? "One or more services are having trouble." : reason instanceof Error ? reason.message : "The service status could not be checked.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void check(); }, [check]);
  return <AppShell>
    <div className="page-intro"><div><h1>How riveflow is doing.</h1><p>We check the services that keep group funds and payment records available.</p></div><Button variant="outline" onClick={() => void check()}><RefreshCw size={14} /> Check again</Button></div>
    {loading ? <div className="card"><Loading label="Checking service status" /></div> : health ? <>
      <Notice tone={health.status === "ok" ? "success" : "error"}><ShieldCheck size={15} /> {health.status === "ok" ? "All checked services are responding." : "Some services are not responding as expected."}</Notice>
      <div className="content-grid three" style={{ marginTop: 18 }}>
        {([["Database", health.db], ["Payments cache", health.redis], ["Background jobs", health.queue]] as const).map(([name, value]) => <section className="card metric-card" key={name}><span className="metric-label">{name}</span><div className="metric-value" style={{ fontSize: 24 }}>{value === "connected" ? "Available" : "Needs attention"}</div><span className="metric-caption">Last checked just now</span></section>)}
      </div>
    </> : <div style={{ marginTop: 16 }}><Notice tone="error">{error}</Notice><p className="text-muted text-small">Your saved group fund details remain available when the service recovers.</p></div>}
  </AppShell>;
}
