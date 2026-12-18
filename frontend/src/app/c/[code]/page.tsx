"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { Brand, Button, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Clearance = components["schemas"]["PublicClearanceDto"];

export default function ClearancePage() {
  const { code } = useParams<{ code: string }>();
  const [data, setData] = useState<Clearance | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get<Clearance>(`/public/clearance/${encodeURIComponent(code)}`, undefined, { auth: false })
      .then(setData)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Clearance record could not be found."))
      .finally(() => setLoading(false));
  }, [code]);
  return <main className="receipt-page"><section className="card receipt-card"><Brand /><span className="receipt-icon"><BadgeCheck size={23} /></span><h1>Split share clearance</h1><p>A checkable record for a person’s share in a split fund.</p>
    {loading ? <Loading label="Checking clearance details" /> : error ? <Notice tone="error">{error}</Notice> : data && <>
      <Notice tone={data.status === "CLEARED" ? "success" : "info"}>{data.status === "CLEARED" ? "This person’s share is cleared." : `Current status: ${data.status.toLowerCase()}.`}</Notice>
      <div className="list-row"><span className="list-row-main"><strong>{data.memberName}</strong><small>Split fund member</small></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Group fund</strong><small>{data.flowTitle}</small></span></div>
      {data.shareKobo && <div className="list-row"><span className="list-row-main"><strong>Share amount</strong></span><span className="list-row-end"><strong>{formatMoney(data.shareKobo, data.currency)}</strong></span></div>}
      <div className="list-row"><span className="list-row-main"><strong>Paid so far</strong></span><span className="list-row-end"><strong>{formatMoney(data.paidKobo, data.currency)}</strong></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Payee</strong><small>{data.payeeName || "Verified fund payee"} · {data.payeeMasked || "Account masked"}</small></span></div>
      <div className="receipt-code">Clearance code: {data.code}</div>
      <Button href={`/f/${data.flowSlug}`}>View split fund</Button>
    </>}
  </section></main>;
}
