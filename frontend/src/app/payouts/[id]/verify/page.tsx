import { ArrowRight, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Brand, Button, Notice } from "@/components/ui";
import { API_BASE_URL } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { formatShortDate } from "@/lib/flow-helpers";
import { formatMoney, type SupportedCurrency } from "@/lib/money";

type PublicPayoutVerifyDto = components["schemas"]["PublicPayoutVerifyDto"];

export const metadata: Metadata = {
  title: "Verify Payout Statement | RiveFlow",
  robots: { index: false, follow: false },
};

async function fetchPayoutVerify(id: string): Promise<PublicPayoutVerifyDto | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/payouts/${encodeURIComponent(id)}/verify`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicPayoutVerifyDto;
  } catch {
    return null;
  }
}

export default async function PublicPayoutVerifyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const record = await fetchPayoutVerify(id);

  if (!record) {
    notFound();
  }

  const currency = (record.currency as SupportedCurrency) || "NGN";
  const paid = record.status === "PAID";

  return (
    <main className="receipt-page">
      <section className="card receipt-card">
        <Brand />
        <span className="receipt-icon">
          {paid ? (
            <CheckCircle2 size={22} />
          ) : record.status === "PROCESSING" ? (
            <Clock size={22} />
          ) : (
            <ShieldAlert size={22} />
          )}
        </span>
        <h1>{paid ? "Verified disbursement" : `Payout status: ${record.status}`}</h1>
        <p>Disbursement details matched with the payout record held by riveflow.</p>

        <Notice tone={paid ? "success" : "info"}>
          <span>Status: {record.status.toLowerCase().replaceAll("_", " ")}</span>
        </Notice>

        <div className="divider" />

        <div className="list-row">
          <span className="list-row-main">
            <strong>Group fund</strong>
            <small>{record.flowTitle}</small>
          </span>
          <span className="list-row-end">
            <strong>{formatMoney(record.amountKobo, currency)}</strong>
          </span>
        </div>

        <div className="list-row">
          <span className="list-row-main">
            <strong>Stated purpose</strong>
            <small>{record.purpose}</small>
          </span>
        </div>

        <div className="list-row">
          <span className="list-row-main">
            <strong>Verified recipient</strong>
            <small>{record.payeeName} ({record.payeeBank ?? ""} · {record.payeeMasked})</small>
          </span>
        </div>

        <div className="list-row">
          <span className="list-row-main">
            <strong>Paid date</strong>
            <small>{formatShortDate(record.paidAt)}</small>
          </span>
        </div>

        {record.koraPayoutRef && (
          <div className="receipt-code">{record.koraPayoutRef}</div>
        )}

        <div style={{ marginTop: 18 }}>
          <Button href={`/f/${encodeURIComponent(record.flowSlug)}`}>
            View fund ledger <ArrowRight size={15} />
          </Button>
        </div>
      </section>
    </main>
  );
}
