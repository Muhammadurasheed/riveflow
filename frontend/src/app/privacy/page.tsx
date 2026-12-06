import Link from 'next/link';
import { PublicLayout } from '@/components/layouts/public-layout';

export default function PrivacyPage() {
  return (
    <PublicLayout>
      <article className="space-y-4 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
        <h1 className="font-display text-3xl font-semibold text-ink-950">Privacy Policy</h1>
        <p className="text-sm leading-relaxed text-ink-600">
          Every public Flow page is marked `noindex, nofollow` and never indexed in public search
          directories. Contributors choose their own visibility per contribution, and the strictest
          privacy setting always wins.
        </p>
        <p className="text-sm leading-relaxed text-ink-600">
          For data inquiries or deletion requests, contact{' '}
          <a href="mailto:rasheed@riveflow.live" className="font-medium text-river-700 hover:underline">
            rasheed@riveflow.live
          </a>
          .
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-river-700 hover:underline">
          Back to home
        </Link>
      </article>
    </PublicLayout>
  );
}
