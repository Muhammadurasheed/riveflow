'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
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
import { API_BASE_URL, createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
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
  const { firebaseUser, profile, idToken, loading: authLoading } = useAuth();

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
    retry: 2,
    retryDelay: 3500,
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

  const counts = useMemo(
    () => ({
      ACTIVE: flows.filter((f) => f.status === 'ACTIVE' || f.status === 'UNDER_REVIEW').length,
      DRAFT: flows.filter((f) => f.status === 'DRAFT').length,
      PAUSED: flows.filter((f) => f.status === 'PAUSED').length,
      CLOSED: flows.filter((f) => f.status === 'CLOSED').length,
    }),
    [flows],
  );

  const filteredFlows = useMemo(
    () =>
      flows.filter((f) =>
        tab === 'ACTIVE'
          ? f.status === 'ACTIVE' || f.status === 'UNDER_REVIEW'
          : f.status === tab,
      ),
    [flows, tab],
  );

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
      <div className="min-w-0 space-y-6">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-600">
              Welcome back, {profile?.displayName ?? firebaseUser?.displayName ?? 'Organiser'}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink-950 sm:text-3xl">
              Your Flows
            </h1>
          </div>

          <Link
            href="/app/new"
            className="hidden min-h-11 items-center gap-2 rounded-full bg-river-700 px-5 text-sm font-semibold text-white dark:text-[#071317] shadow-[var(--shadow-1)] hover:opacity-92 md:inline-flex"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>New Flow</span>
          </Link>
        </div>

        {/* Attention strip for unfinished drafts */}
        {!error && counts.DRAFT > 0 && tab !== 'DRAFT' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sun/35 bg-sun/10 px-4 py-3 text-sm">
            <span className="font-medium text-ink-950">
              You have {counts.DRAFT} saved {counts.DRAFT === 1 ? 'draft' : 'drafts'} waiting to publish.
            </span>
            <button
              type="button"
              onClick={() => setTab('DRAFT')}
              className="cursor-pointer font-semibold text-river-700 hover:underline"
            >
              View drafts
            </button>
          </div>
        )}

        {error ? (
          <ErrorBoundaryView
            title="API connection unavailable"
            message={`Unable to load your Flows from ${API_BASE_URL}. If the backend service is deploying or waking up on Render, wait a few seconds and retry.`}
            onRetry={() => void refetch()}
          />
        ) : (
          <>
            <div className="overflow-x-auto pb-1">
              <SegmentedControl
                ariaLabel="Filter flows by status"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'ACTIVE', label: `Active (${counts.ACTIVE})` },
                  { value: 'DRAFT', label: `Drafts (${counts.DRAFT})` },
                  { value: 'PAUSED', label: `Paused (${counts.PAUSED})` },
                  { value: 'CLOSED', label: `Closed (${counts.CLOSED})` },
                ]}
              />
            </div>

            {isLoading ? (
              <div className="grid gap-4 md:grid-cols-2">
                <FlowCardSkeleton />
                <FlowCardSkeleton />
              </div>
            ) : filteredFlows.length === 0 ? (
              <EmptyState
                imageKey="e1EmptyFlows"
                title={tab === 'ACTIVE' ? 'No active Flows yet' : `No ${tab.toLowerCase()} Flows`}
                description="Create a collective Pool or Split link in under four minutes with upfront destination verification."
                actionLabel="Start a Flow"
                onAction={() => router.push('/app/new')}
              />
            ) : (
              <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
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
                      className="flex min-w-0 w-full flex-col justify-between overflow-hidden rounded-[22px] border border-line bg-surface p-3.5 shadow-[var(--shadow-1)] transition-shadow hover:shadow-[var(--shadow-2)] sm:p-4"
                    >
                      <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
                        <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-2 sm:h-16 sm:w-24">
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
                          <div className="flex min-w-0 items-start justify-between gap-1.5 sm:gap-2">
                            <Link
                              href={
                                flow.status === 'DRAFT'
                                  ? `/app/new?flowId=${flow.id}`
                                  : `/app/f/${flow.id}`
                              }
                              className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-950 hover:text-river-700 sm:text-base"
                            >
                              {flow.title}
                            </Link>
                            <button
                              type="button"
                              aria-label={`Actions for ${flow.title}`}
                              onClick={() => setSelectedFlow(flow)}
                              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-600 hover:bg-surface-2 sm:h-10 sm:w-10"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                            <StatusPill
                              tone={
                                flow.status === 'ACTIVE'
                                  ? 'success'
                                  : flow.status === 'UNDER_REVIEW'
                                    ? 'danger'
                                    : flow.status === 'DRAFT'
                                      ? 'warning'
                                      : 'muted'
                              }
                              label={flow.status === 'UNDER_REVIEW' ? 'Under Review' : flow.type}
                            />
                            <span className="truncate text-xs text-ink-400 tabular-nums">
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
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-ink-600 tabular-nums">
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
          </>
        )}
      </div>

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
              <span>{selectedFlow.status === 'DRAFT' ? 'Resume Draft' : 'Open Dashboard'}</span>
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
                <span>View Public Page</span>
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
                <Copy className="h-4 w-4 shrink-0" />
                <span>Copy public link</span>
              </Button>
            )}

            <Button
              variant="secondary"
              className="w-full"
              loading={duplicateMutation.isPending}
              onClick={() => duplicateMutation.mutate(selectedFlow.id)}
            >
              <span>Duplicate as Draft</span>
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
                    <PauseCircle className="h-4 w-4 shrink-0" />
                    <span>Pause contributions</span>
                  </>
                ) : (
                  <>
                    <PlayCircle className="h-4 w-4 shrink-0" />
                    <span>Resume contributions</span>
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
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>Delete Draft</span>
              </Button>
            )}
          </div>
        )}
      </ResponsiveSheet>

      <ConfirmDialog
        open={Boolean(confirmDeleteFlow)}
        onOpenChange={(open) => !open && setConfirmDeleteFlow(null)}
        title="Delete this draft?"
        description="Drafts with no contributions can be removed permanently. This action cannot be undone."
        confirmLabel="Delete Draft"
        loading={deleteDraftMutation.isPending}
        onConfirm={() => confirmDeleteFlow && deleteDraftMutation.mutate(confirmDeleteFlow.id)}
      />
    </AppLayout>
  );
}
