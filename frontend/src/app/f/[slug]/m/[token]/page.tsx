import { ArrowRight, KeyRound } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicLayout } from '@/components/layouts/public-layout';
import { MemberPortalView } from '@/components/public-flow/member-portal-view';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type PublicMemberPortalDto = components['schemas']['PublicMemberPortalDto'];
type PublicFlowDto = components['schemas']['PublicFlowDto'];

export const metadata: Metadata = {
  title: 'Your Member Contribution Link — RiveFlow',
  robots: { index: false, follow: false },
};

async function fetchMemberPortal(
  slug: string,
  token: string,
): Promise<PublicMemberPortalDto | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/flows/${encodeURIComponent(slug)}/members/${encodeURIComponent(token)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicMemberPortalDto;
  } catch {
    return null;
  }
}

async function fetchPublicFlow(slug: string): Promise<PublicFlowDto | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/flows/${encodeURIComponent(slug)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    return (await res.json()) as PublicFlowDto;
  } catch {
    return null;
  }
}

export default async function SplitMemberPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  const portal = await fetchMemberPortal(slug, token);

  if (!portal) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-md space-y-5 rounded-[24px] border border-line bg-surface p-7 text-center shadow-[var(--shadow-2)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sun/15 text-sun">
            <KeyRound className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-ink-950">
              This personal link is no longer active
            </h1>
            <p className="text-sm text-ink-600">
              Your organiser may have rotated your access token or updated the roster. Ask the
              organiser for a new personal link, or visit the public Flow page.
            </p>
          </div>
          <Link
            href={`/f/${encodeURIComponent(slug)}`}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-river-700 px-5 text-sm font-semibold text-white"
          >
            Open Flow page
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </PublicLayout>
    );
  }

  const publicFlow = await fetchPublicFlow(slug);

  return (
    <MemberPortalView
      initialPortal={portal}
      publicFlow={publicFlow}
      rawToken={token}
    />
  );
}
