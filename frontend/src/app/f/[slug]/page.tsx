import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicFlowView } from '@/components/public-flow/public-flow-view';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type PublicFlowDto = components['schemas']['PublicFlowDto'];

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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const flow = await fetchPublicFlow(slug);
  if (!flow) {
    return {
      title: 'Flow not found | RiveFlow',
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${flow.title} | RiveFlow`,
    description: flow.story.slice(0, 140),
    robots: { index: false, follow: false },
    openGraph: {
      title: flow.title,
      description: `Organised by ${flow.owner.displayName}${flow.payee ? ` · Verified payee: ${flow.payee.resolvedName}` : ''}`,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: flow.title,
      description: `Transparent shared pot by ${flow.owner.displayName}`,
    },
  };
}

export default async function PublicFlowPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ ref?: string; reference?: string; s?: string; m?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const flow = await fetchPublicFlow(slug);

  if (!flow) {
    notFound();
  }

  return (
    <PublicFlowView
      initialFlow={flow}
      initialRefParam={query.ref ?? query.reference}
      initialSourceParam={query.s}
      initialMemberToken={query.m}
    />
  );
}
