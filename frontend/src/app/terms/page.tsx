import Link from 'next/link';
import { PublicLayout } from '@/components/layouts/public-layout';

export default function TermsPage() {
  return (
    <PublicLayout>
      <article className="space-y-4 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
        <h1 className="font-display text-3xl font-semibold text-ink-950">Terms of Service</h1>
        <p className="text-sm leading-relaxed text-ink-600">
          RiveFlow (operated by Rive Ltd) provides software for shared group obligations,
          transparent ledgers, and verified payment disbursements powered by Kora.
        </p>
        <p className="text-sm leading-relaxed text-ink-600">
          Organisers are responsible for accurate Flow descriptions, legitimate payees, and timely
          fulfilment of stated obligations. Full legal terms are published prior to production launch.
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-river-700 hover:underline">
          Back to home
        </Link>
      </article>
    </PublicLayout>
  );
}
