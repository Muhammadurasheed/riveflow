'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  LogOut,
  MoreVertical,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { AppLayout } from '@/components/layouts/app-layout';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';
import { MoneyAmount } from '@/components/ui/money-amount';
import { ProgressBar } from '@/components/ui/progress-bar';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { RIVEFLOW_IMAGES, type RiveFlowImageKey } from '@/lib/images';
import type { SupportedCurrency } from '@/lib/money';

type FlowDto = components['schemas']['FlowResponseDto'];
type TabKey = 'ACTIVE' | 'DRAFT' | 'PAUSED' | 'CLOSED';

const CATEGORY_COVER_KEY: Record<string, RiveFlowImageKey> = {
  SCHOOL: 'i5CoverSchool',
  MEDICAL: 'i6CoverMedical',
  RENT_BILLS: 'i7CoverRent',
  EVENT: 'i8CoverEvent',
  COMMUNITY: 'i9CoverCommunity',
  FAMILY: 'i10CoverFamily',
  GROUP_PURCHASE: 'i11CoverGroupPurchase',
  EMERGENCY: 'i12CoverOther',
  OTHER: 'i12CoverOther',
};

export default function OrganiserHomePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { firebaseUser, profile, idToken, loading: authLoading, logout } = useAuth();

  const [tab, setTab] = useState<TabKey>('ACTIVE');
  const [selectedFlow, setSelectedFlow] = useState<FlowDto | null>(null);
  const [confirmDeleteFlow, setConfirmDeleteFlow] = useState<FlowDto | null>(null);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace('/auth?returnTo=/app');
    }
  }, [authLoading, firebaseUser, router]);

  const {
    data: flows = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['my-flows', idToken],
    enabled: Boolean(idToken),
    queryFn: async () => {
      if (!idToken) return [];
      const res = await createAuthedClient(idToken).GET('/flows');
      return unwrapApi(res);
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: async (flowId: string) => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).POST('/flows/{id}/duplicate', {
        params: { path: { id: flowId } },
      });
      return unwrapApi(res);
    },
    onSuccess: (copy) => {
      void queryClient.invalidateQueries({ queryKey: ['my-flows'] });
      setSelectedFlow(null);
      showToast('Flow duplicated as draft');
      if (copy) router.push(`/app/new?flowId=${copy.id}`);
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const togglePauseMutation = useMutation({
    mutationFn: async (flow: FlowDto) => {
      if (!idToken) throw new Error('Not signed in');
      const client = createAuthedClient(idToken);
      const res =
        flow.status === 'ACTIVE'
          ? await client.POST('/flows/{id}/pause', { params: { path: { id: flow.id } } })
          : await client.POST('/flows/{id}/resume', { params: { path: { id: flow.id } } });
      return unwrapApi(res);
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['my-flows'] });
      setSelectedFlow(null);
      showToast(updated?.status === 'PAUSED' ? 'Flow paused' : 'Flow resumed');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const deleteDraftMutation = useMutation({
    mutationFn: async (flowId: string) => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).DELETE('/flows/{id}', {
        params: { path: { id: flowId } },
      });
      if (!res.response.ok) {
        const body = await res.response.clone().json().catch(() => null);
        throw new Error(extractApiError(body));
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-flows'] });
      setConfirmDeleteFlow(null);
      setSelectedFlow(null);
      showToast('Draft deleted');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const filteredFlows = useMemo(
    () => flows.filter((f) => f.status === tab),
    [flows, tab],
  );
  const draftCount = useMemo(() => flows.filter((f) => f.status === 'DRAFT').length, [flows]);

  if (authLoading || (!firebaseUser && !authLoading)) {
    return (
      <AppLayout>
        <div className="grid gap-4 md:grid-cols-2">
          <FlowCardSkeleton />
          <FlowCardSkeleton />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-600">
              Welcome back, {profile?.displayName ?? firebaseUser?.displayName ?? 'Organiser'}
            </p>
            <h1 className="font-display text-3xl font-semibold text-ink-950">Your Flows</h1>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void logout().then(() => router.push('/'))}
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
            <Link
              href="/app/new"
              className="hidden min-h-12 items-center gap-2 rounded-full bg-river-700 px-5 text-sm font-semibold text-white dark:text-[#071317] shadow-[var(--shadow-1)] hover:opacity-92 md:inline-flex"
            >
              <Plus className="h-4 w-4" />
              New Flow
            </Link>
          </div>
        </div>

        {/* Attention strip for unfinished drafts */}
        {draftCount > 0 && tab !== 'DRAFT' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sun/35 bg-sun/10 px-4 py-3 text-sm">
            <span className="font-medium text-ink-950">
              You have {draftCount} saved {draftCount === 1 ? 'draft' : 'drafts'} waiting to publish.
            </span>
            <button
              type="button"
              onClick={() => setTab('DRAFT')}
              className="font-semibold text-river-700 hover:underline cursor-pointer"
            >
              View drafts
            </button>
          </div>
        )}

        <div className="overflow-x-auto pb-1">
          <SegmentedControl
            ariaLabel="Filter flows by status"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'DRAFT', label: `Drafts${draftCount ? ` (${draftCount})` : ''}` },
              { value: 'PAUSED', label: 'Paused' },
              { value: 'CLOSED', label: 'Closed' },
            ]}
          />
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <FlowCardSkeleton />
            <FlowCardSkeleton />
          </div>
        ) : error ? (
          <ErrorBoundaryView onRetry={() => void refetch()} />
        ) : filteredFlows.length === 0 ? (
          <EmptyState
            imageKey="e1EmptyFlows"
            title={tab === 'ACTIVE' ? 'No active Flows yet' : `No ${tab.toLowerCase()} Flows`}
            description="Your first Flow takes about four minutes to set up and share."
            actionLabel="Start a Flow"
            onAction={() => router.push('/app/new')}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredFlows.map((flow) => {
              const target = flow.targetKobo ? BigInt(flow.targetKobo) : 0n;
              const raised = BigInt(flow.raisedKobo || '0');
              const pct = target > 0n ? Math.min(100, Number((raised * 100n) / target)) : 0;
              const coverAsset =
                RIVEFLOW_IMAGES[CATEGORY_COVER_KEY[flow.category] ?? 'i12CoverOther'];
              const currency = (flow.currency as SupportedCurrency) || 'NGN';

              return (
                <article
                  key={flow.id}
                  className="flex flex-col justify-between rounded-[22px] border border-line bg-surface p-4 shadow-[var(--shadow-1)]"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                      <Image
                        src={coverAsset.src}
                        alt={coverAsset.alt}
                        width={coverAsset.width}
                        height={coverAsset.height}
                        className="h-full w-full object-cover"
                        sizes="96px"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={
                            flow.status === 'DRAFT'
                              ? `/app/new?flowId=${flow.id}`
                              : `/app/f/${flow.id}`
                          }
                          className="truncate text-base font-semibold text-ink-950 hover:text-river-700"
                        >
                          {flow.title}
                        </Link>
                        <button
                          type="button"
                          aria-label={`Actions for ${flow.title}`}
                          onClick={() => setSelectedFlow(flow)}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-600 hover:bg-surface-2 cursor-pointer"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <StatusPill
                          tone={
                            flow.status === 'ACTIVE'
                              ? 'success'
                              : flow.status === 'DRAFT'
                                ? 'warning'
                                : 'muted'
                          }
                          label={flow.type}
                        />
                        <span className="text-xs text-ink-400 tabular-nums">
                          {flow.acceptedPaymentCurrencies.join(' · ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <ProgressBar
                      percent={pct}
                      complete={target > 0n && raised >= target}
                      label={`${flow.title} progress`}
                    />
                    <div className="flex items-baseline justify-between text-xs text-ink-600 tabular-nums">
                      <span className="font-semibold text-ink-950">
                        <MoneyAmount minor={raised} currency={currency} /> raised
                      </span>
                      <span>
                        {target > 0n ? (
                          <>
                            of <MoneyAmount minor={target} currency={currency} /> ({pct}%)
                          </>
                        ) : (
                          'Open target'
                        )}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Mobile Extended FAB */}
      <Link
        href="/app/new"
        className="fixed right-4 bottom-20 z-20 inline-flex min-h-12 items-center gap-2 rounded-full bg-river-700 px-5 text-sm font-semibold text-white dark:text-[#071317] shadow-[var(--shadow-3)] md:hidden"
      >
        <Plus className="h-4 w-4" />
        New Flow
      </Link>

      {/* Overflow Action Sheet */}
      <ResponsiveSheet
        open={Boolean(selectedFlow)}
        onOpenChange={(open) => !open && setSelectedFlow(null)}
        title={selectedFlow?.title ?? 'Flow actions'}
        description={`Slug: ${selectedFlow?.slug ?? ''}`}
      >
        {selectedFlow && (
          <div className="space-y-2.5">
            <Button
              variant="primary"
              className="w-full"
              onClick={() => {
                const target =
                  selectedFlow.status === 'DRAFT'
                    ? `/app/new?flowId=${selectedFlow.id}`
                    : `/app/f/${selectedFlow.id}`;
                setSelectedFlow(null);
                router.push(target);
              }}
            >
              {selectedFlow.status === 'DRAFT' ? 'Resume Draft' : 'Open Dashboard'}
            </Button>

            {selectedFlow.status !== 'DRAFT' && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => {
                  const slug = selectedFlow.slug;
                  setSelectedFlow(null);
                  router.push(`/f/${slug}`);
                }}
              >
                View Public Page
              </Button>
            )}

            {selectedFlow.status !== 'DRAFT' && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={async () => {
                  const link = `${window.location.origin}/f/${selectedFlow.slug}?s=link`;
                  await navigator.clipboard.writeText(link);
                  showToast('Flow link copied');
                  setSelectedFlow(null);
                }}
              >
                <Copy className="h-4 w-4" />
                Copy public link
              </Button>
            )}

            <Button
              variant="secondary"
              className="w-full"
              loading={duplicateMutation.isPending}
              onClick={() => duplicateMutation.mutate(selectedFlow.id)}
            >
              Duplicate as Draft
            </Button>

            {(selectedFlow.status === 'ACTIVE' || selectedFlow.status === 'PAUSED') && (
              <Button
                variant="secondary"
                className="w-full"
                loading={togglePauseMutation.isPending}
                onClick={() => togglePauseMutation.mutate(selectedFlow)}
              >
                {selectedFlow.status === 'ACTIVE' ? (
                  <>
                    <PauseCircle className="h-4 w-4" />
                    Pause contributions
                  </>
                ) : (
                  <>
                    <PlayCircle className="h-4 w-4" />
                    Resume contributions
                  </>
                )}
              </Button>
            )}

            {selectedFlow.status === 'DRAFT' && (
              <Button
                variant="danger"
                className="w-full"
                onClick={() => setConfirmDeleteFlow(selectedFlow)}
              >
                <Trash2 className="h-4 w-4" />
                Delete Draft
              </Button>
            )}
          </div>
        )}
      </ResponsiveSheet>

      <ConfirmDialog
        open={Boolean(confirmDeleteFlow)}
        onOpenChange={(open) => !open && setConfirmDeleteFlow(null)}
        title="Delete this draft?"
        description="Drafts with no contributions can be removed permanently. This cannot be undone."
        confirmLabel="Delete Draft"
        loading={deleteDraftMutation.isPending}
        onConfirm={() => confirmDeleteFlow && deleteDraftMutation.mutate(confirmDeleteFlow.id)}
      />
    </AppLayout>
  );
}
