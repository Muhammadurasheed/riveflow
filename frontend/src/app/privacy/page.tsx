import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/ui";

export default function PrivacyPage() {
  return (
    <AppShell backHref="/" title="Privacy Policy">
      <article className="card card-pad page-stack">
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          Every public fund page is marked <code>noindex, nofollow</code> and never indexed in public
          search directories. Contributors choose their own visibility per contribution, and the
          strictest privacy setting always wins.
        </p>
        <p style={{ margin: 0, color: "var(--ink-soft)", lineHeight: 1.75 }}>
          For data inquiries or deletion requests, contact{" "}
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
