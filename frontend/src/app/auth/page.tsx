import Link from 'next/link';
import { PublicLayout } from '@/components/layouts/public-layout';
import { StatusPill } from '@/components/ui/status-pill';

export default function AuthPlaceholderPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-md rounded-[24px] border border-line bg-surface p-6 text-center shadow-[var(--shadow-2)]">
        <StatusPill tone="river" label="Phase 2B Wiring Next" />
        <h1 className="mt-4 font-display text-2xl font-semibold text-ink-950">
          Organiser Sign In
        </h1>
        <p className="mt-2 text-sm text-ink-600">
          Google and Email/Password authentication connects here in Phase 2B once Phase 1’s design
          system passes review.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <Link
            href="/design"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-river-700 px-6 text-sm font-semibold text-white dark:text-[#071317]"
          >
            Inspect /design Gallery
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-line bg-surface px-6 text-sm font-semibold text-ink-950"
          >
            Back to Landing
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
