"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Brand, Loading, Notice } from "@/components/ui";

export default function ReceiptReturnPage() {
  const router = useRouter();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("riveflow-pending-receipt");
      if (!saved) { setMissing(true); return; }
      const receipt = JSON.parse(saved) as { code?: string; reference?: string };
      if (!receipt.code) { setMissing(true); return; }
      sessionStorage.removeItem("riveflow-pending-receipt");
      router.replace(`/r/${encodeURIComponent(receipt.code)}${receipt.reference ? `?reference=${encodeURIComponent(receipt.reference)}` : ""}`);
    } catch {
      setMissing(true);
    }
  }, [router]);

  return <main className="receipt-page"><section className="card receipt-card"><Brand />{missing ? <><h1>We could not find your receipt.</h1><p>Open the receipt link from your payment confirmation, or return to the group fund.</p><Notice tone="error">Your payment may still have gone through. Contact the fund organiser before paying again.</Notice></> : <Loading label="Opening your payment receipt" />}</section></main>;
}
