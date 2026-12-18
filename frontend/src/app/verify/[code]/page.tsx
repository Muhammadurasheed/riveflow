"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Brand, Button, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import type { components } from "@/lib/api/schema";

type Receipt = components["schemas"]["PublicReceiptVerifyDto"];

export default function VerifyReceiptPage() {
  const { code } = useParams<{ code: string }>();
  const [data, setData] = useState<Receipt | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get<Receipt>(`/public/receipts/${encodeURIComponent(code)}/verify`, undefined, { auth: false })
      .then(setData)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Receipt could not be verified."))
      .finally(() => setLoading(false));
  }, [code]);
  return <main className="receipt-page"><section className="card receipt-card"><Brand /><span className="receipt-icon"><ShieldCheck size={22} /></span><h1>Check a receipt</h1><p>Receipt details are matched with the payment record held by riveflow.</p>
    {loading ? <Loading label="Checking this receipt" /> : error ? <Notice tone="error">{error}</Notice> : data && <><Notice tone={data.status === "SUCCESS" ? "success" : "info"}><ShieldCheck size={15} /> This receipt is {data.status.toLowerCase().replaceAll("_", " ")}.</Notice><div className="list-row"><span className="list-row-main"><strong>Group fund</strong><small>{data.flowTitle}</small></span></div><div className="list-row"><span className="list-row-main"><strong>Receipt code</strong><small className="mono-code">{data.receiptCode}</small></span><span className="list-row-end"><strong>{data.source === "CASH_RECORDED" ? "Cash record" : "Online payment"}</strong></span></div><div className="list-row"><span className="list-row-main"><strong>Contributor</strong><small>{data.isAnonymous ? "Private" : data.displayName}</small></span><span className="list-row-end"><strong>{data.amountHidden ? "Hidden" : data.currency}</strong></span></div><p className="text-muted text-small">This check confirms the receipt code and status. Private amounts and names are not shown here.</p><Link className="text-link" href={`/r/${encodeURIComponent(code)}`}><ArrowLeft size={14} /> Back to receipt</Link></>}
    <div style={{ marginTop: 18 }}><Button href="/">Return to riveflow</Button></div>
  </section></main>;
}
