"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { AppShell, Button, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";

type HealthStatus = { status: string; db?: string; redis?: string; queue?: string };

export default function ApiStatusPage() {
  const [data, setData] = useState<HealthStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get<HealthStatus>("/health", undefined, { auth: false });
      setData(res);
    } catch {
      setError("Could not reach the RiveFlow API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <AppShell backHref="/" title="API & infrastructure status">
      <div className="card card-pad">
        <div className="card-title">
          <div>
            <h2>System connectivity</h2>
            <p className="card-subtitle" style={{ margin: "4px 0 0" }}>
              Live status of the API, database, cache, and background queue.
            </p>
          </div>
          <Button variant="outline" onClick={() => void checkHealth()} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </Button>
        </div>

        {loading ? (
          <Loading label="Checking system health" />
        ) : error ? (
          <Notice tone="error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </Notice>
        ) : data ? (
          <div className="content-grid two">
            {(["status", "db", "redis", "queue"] as const).map((key) => {
              const value = data[key] ?? "unknown";
              const ok = value === "ok" || value === "connected";
              return (
                <div className="list-row" key={key}>
                  <span className="list-row-main">
                    <strong style={{ textTransform: "uppercase" }}>{key}</strong>
                  </span>
                  <span className={`badge-pill ${ok ? "success" : "error"}`}>
                    {ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                    <span>{value}</span>
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
