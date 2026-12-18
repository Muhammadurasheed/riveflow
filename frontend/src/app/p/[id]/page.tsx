"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck, CircleHelp } from "lucide-react";
import { Brand, Button, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Payout = components["schemas"]["PublicPayoutVerifyDto"];

export default function PublicPayoutVerificationPage() {
  const { id } = useParams<{ id: string }>();
  const [payout, setPayout] = useState<Payout | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get<Payout>(`/public/payouts/${encodeURIComponent(id)}/verify`, undefined, { auth: false })
      .then(setPayout)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Payout details could not be verified."))
      .finally(() => setLoading(false));
  }, [id]);
  return <main className="receipt-page"><section className="card receipt-card"><Brand /><span className="receipt-icon">{payout?.status === "PAID" ? <BadgeCheck size={23} /> : <CircleHelp size={23} />}</span><h1>Check a payout</h1><p>A public record of a payout from a riveflow group fund.</p>
    {loading ? <Loading label="Checking payout details" /> : error ? <Notice tone="error">{error}</Notice> : payout && <>
      <Notice tone={payout.status === "PAID" ? "success" : "info"}>{payout.status === "PAID" ? "This payout is marked as paid." : `Current payout status: ${payout.status.toLowerCase().replaceAll("_", " ")}.`}</Notice>
      <div className="receipt-total">{formatMoney(payout.amountKobo, payout.currency)}<small>Amount</small></div>
      <div className="list-row"><span className="list-row-main"><strong>Group fund</strong><small>{payout.flowTitle}</small></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Purpose</strong><small>{payout.purpose}</small></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Payee</strong><small>{payout.payeeName} · {payout.payeeBank || "Verified account"}</small></span><span className="list-row-end"><strong>{payout.payeeMasked}</strong></span></div>
      {payout.paidAt && <div className="list-row"><span className="list-row-main"><strong>Paid on</strong></span><span className="list-row-end"><strong>{new Date(payout.paidAt).toLocaleDateString()}</strong></span></div>}
    </>}
    <div style={{ marginTop: 20 }}><Button href={payout ? `/f/${payout.flowSlug}` : "/"}>Back to group fund</Button></div>
  </section></main>;
}
