import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/ui";

export default function TermsPage() {
  return (
    <AppShell backHref="/" title="Terms of Service">
      <article className="card card-pad page-stack">
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          RiveFlow provides software for shared group obligations, transparent ledgers, and
          verified payment disbursements.
        </p>
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          Organisers are responsible for accurate fund descriptions, legitimate payees, and timely
          fulfilment of stated obligations.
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
