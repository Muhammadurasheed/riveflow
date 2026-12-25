import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/ui";

export default function CompliancePage() {
  return (
    <AppShell backHref="/" title="Compliance & Trust">
      <article className="card card-pad page-stack">
        <div className="icon-text" style={{ color: "var(--green)" }}>
          <ShieldCheck size={18} />
          <strong>Verified payouts &amp; transparent records</strong>
        </div>
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          RiveFlow enforces destination account verification before disbursements are enabled,
          tiered organiser identity checks for higher payout limits, and immutable ledger records
          for every online and cash contribution.
        </p>
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          For compliance or verification inquiries, contact{" "}
          <a href="mailto:hello@riveflow.app" className="text-link">
            hello@riveflow.app
          </a>
          .
        </p>
        <div>
          <Link href="/" className="text-link">
            <ArrowLeft size={14} /> Back to home
          </Link>
        </div>
      </article>
    </AppShell>
  );
}
