import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/ui";

export default function PrivacyPage() {
  return (
    <AppShell backHref="/" title="Privacy Policy">
      <article className="card card-pad page-stack">
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          Public fund pages are kept private to the people you share them with and are never listed
          in search engines or public directories. Contributors choose how their name and amount
          appear per contribution, and the strictest privacy setting always applies.
        </p>
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          For data inquiries or deletion requests, reach out through our{" "}
          <Link href="/contact" className="text-link">
            contact form
          </Link>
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
