"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { CircleCheck, CircleHelp, RefreshCw, ShieldCheck } from "lucide-react";
import { Brand, Button, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Receipt = components["schemas"]["PublicReceiptVerifyDto"];
type Status = components["schemas"]["PublicContributionStatusDto"];

export default function ReceiptPage() {
  return <Suspense fallback={<main className="receipt-page"><section className="card receipt-card"><Brand /><Loading label="Opening your receipt" /></section></main>}><ReceiptContent /></Suspense>;
}

function ReceiptContent() {
  const { code } = useParams<{ code: string }>();
  const search = useSearchParams();
  const reference = search.get("reference");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError("");
    try {
      const [verified, contribution] = await Promise.all([
        api.get<Receipt>(`/public/receipts/${encodeURIComponent(code)}/verify`, undefined, { auth: false }),
        reference ? api.get<Status>(`/public/contributions/${encodeURIComponent(reference)}`, undefined, { auth: false }).catch(() => null) : Promise.resolve(null),
      ]);
      setReceipt(verified);
      setStatus(contribution);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The receipt could not be verified.");
    } finally { setLoading(false); }
  }, [code, reference]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!status || !["INITIATED", "PENDING"].includes(status.status)) return;
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [status, load]);

  const currentStatus = status?.status || receipt?.status || "PENDING";
  const success = currentStatus === "SUCCESS";
  const pending = ["INITIATED", "PENDING"].includes(currentStatus);

  return <main className="receipt-page"><article className="card receipt-card">
    <Brand />
    {loading ? <Loading label="Checking your receipt" /> : error ? <><h1>We could not verify this receipt.</h1><p>{error}</p><Notice tone="error">Check the code or contact the person who shared this group fund.</Notice><div className="form-actions"><Button variant="outline" onClick={() => void load()}><RefreshCw size={14} /> Try again</Button><Button href="/">Back to riveflow</Button></div></> : receipt ? <>
      <span className="receipt-icon">{success ? <CircleCheck size={23} /> : <CircleHelp size={23} />}</span>
      <h1>{success ? "Payment confirmed" : pending ? "Payment is processing" : "Payment not completed"}</h1>
      <p>{success ? "This contribution is in the group fund record." : pending ? "We are waiting for confirmation from the payment provider. This page will check again." : "This payment did not complete. Check with your bank before trying again."}</p>
      {!receipt.amountHidden && receipt.amountKobo && <div className="receipt-total tabular-money">{formatMoney(receipt.amountKobo, receipt.currency)}<small>Contribution amount</small></div>}
      <div className="list-row"><span className="list-row-main"><strong>Group fund</strong><small>{receipt.flowTitle}</small></span><span className="list-row-end"><Link className="text-link" href={`/f/${receipt.flowSlug}`}>View fund</Link></span></div>
      <div className="list-row"><span className="list-row-main"><strong>Paid by</strong><small>{receipt.isAnonymous ? "Private contributor" : receipt.displayName}</small></span><span className="list-row-end"><strong>{receipt.paymentCurrency}</strong><small>{receipt.source === "CASH_RECORDED" ? "Cash record" : "Online payment"}</small></span></div>
      {receipt.payeeName && <div className="list-row"><span className="list-row-main"><strong>Payee</strong><small>{receipt.payeeName}</small></span><span className="list-row-end"><strong className="mono-code">{receipt.payeeMasked}</strong></span></div>}
      <div className="receipt-code mono-code">Receipt code: {receipt.receiptCode}</div>
      <Notice tone={success ? "success" : "info"}><ShieldCheck size={15} /> Receipt details are checked against the riveflow record.</Notice>
      <div className="form-actions"><Button href={`/verify/${encodeURIComponent(receipt.receiptCode)}`} variant="outline">Verify receipt details</Button><Button href={`/f/${receipt.flowSlug}`}>Return to fund</Button></div>
    </> : <><h1>Receipt not found.</h1><p>Check that you have the full receipt code.</p></>}
  </article></main>;
}
