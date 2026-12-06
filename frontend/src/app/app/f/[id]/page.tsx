'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { AppLayout } from '@/components/layouts/app-layout';
import { FlowDashboardOverview } from '@/components/organiser/flow-dashboard-overview';
import { FlowDashboardPayouts } from '@/components/organiser/flow-dashboard-payouts';
import { FlowDashboardPeople } from '@/components/organiser/flow-dashboard-people';
import { FlowDashboardSettings } from '@/components/organiser/flow-dashboard-settings';
import { FlowDashboardUpdates } from '@/components/organiser/flow-dashboard-updates';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { API_BASE_URL, createAuthedClient, unwrapApi } from '@/lib/api/client';

type DashboardTab = 'OVERVIEW' | 'PEOPLE' | 'PAYOUTS' | 'UPDATES' | 'SETTINGS';

export default function OrganiserFlowDashboardPage() {
  const params = useParams<{ id: string }>();
  const flowId = params.id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { firebaseUser, idToken, loading: authLoading } = useAuth();

  const [tab, setTab] = useState<DashboardTab>('OVERVIEW');
  const [recordCashOpen, setRecordCashOpen] = useState(false);
  const [nudgeSheetOpen, setNudgeSheetOpen] = useState(false);
  const [sseLive, setSseLive] = useState(false);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace(`/auth?returnTo=/app/f/${encodeURIComponent(flowId)}`);
    }
  }, [authLoading, firebaseUser, router, flowId]);

  const overviewQuery = useQuery({
    queryKey: ['flow-overview', flowId, idToken],
    enabled: Boolean(idToken && flowId),
    queryFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).GET('/flows/{id}/overview', {
        params: { path: { id: flowId } },
      });
      return unwrapApi(res);
    },
  });

  const recentContribsQuery = useQuery({
    queryKey: ['flow-contributions', flowId, 'ALL', '', idToken],
    enabled: Boolean(idToken && flowId),
    queryFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).GET('/flows/{id}/contributions', {
        params: { path: { id: flowId }, query: { limit: '15' } },
      });
      return unwrapApi(res);
    },
  });

  const flowSlug = overviewQuery.data?.flow.slug;
  const flowStatus = overviewQuery.data?.flow.status;

  // Live SSE updates on Organiser Dashboard so phone contributions tick live!
  useEffect(() => {
    if (!flowSlug || flowStatus === 'DRAFT' || typeof EventSource === 'undefined') {
      return;
    }
    const es = new EventSource(
      `${API_BASE_URL}/public/flows/${encodeURIComponent(flowSlug)}/stream`,
    );
    setSseLive(true);

    const refreshAll = () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flowId] });
      void queryClient.invalidateQueries({ queryKey: ['flow-contributions', flowId] });
      void queryClient.invalidateQueries({ queryKey: ['flow-members', flowId] });
      void queryClient.invalidateQueries({ queryKey: ['flow-updates', flowId] });
    };

    es.addEventListener('CONTRIBUTION_CONFIRMED', refreshAll);
    es.addEventListener('CASH_RECORDED', refreshAll);
    es.addEventListener('FLOW_UPDATED', refreshAll);
    es.onerror = () => {
      setSseLive(false);
    };

    return () => {
      setSseLive(false);
      es.close();
    };
  }, [flowSlug, flowStatus, flowId, queryClient]);

  if (authLoading || overviewQuery.isLoading || !idToken) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <FlowCardSkeleton />
          <FlowCardSkeleton />
        </div>
      </AppLayout>
    );
  }

  if (overviewQuery.error || !overviewQuery.data) {
    return (
      <AppLayout>
        <ErrorBoundaryView onRetry={() => void overviewQuery.refetch()} />
      </AppLayout>
    );
  }

  const overview = overviewQuery.data;
  const { flow } = overview;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600 hover:text-ink-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Flows
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
                {flow.title}
              </h1>
              <StatusPill
                tone={
                  flow.status === 'ACTIVE'
                    ? 'success'
                    : flow.status === 'PAUSED'
                      ? 'warning'
                      : 'muted'
                }
                label={flow.status}
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <SegmentedControl
            ariaLabel="Flow dashboard sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'OVERVIEW', label: 'Overview' },
              { value: 'PEOPLE', label: `People (${overview.confirmedCount})` },
              { value: 'PAYOUTS', label: 'Payouts' },
              { value: 'UPDATES', label: 'Updates' },
              { value: 'SETTINGS', label: 'Settings' },
            ]}
          />
        </div>

        {tab === 'OVERVIEW' && (
          <FlowDashboardOverview
            overview={overview}
            recentContributions={recentContribsQuery.data?.items ?? []}
            sseLive={sseLive}
            onOpenRecordCash={() => {
              setTab('PEOPLE');
              setRecordCashOpen(true);
            }}
            onOpenNudges={() => {
              setTab('PEOPLE');
              setNudgeSheetOpen(true);
            }}
          />
        )}

        {tab === 'PEOPLE' && (
          <FlowDashboardPeople
            flow={flow}
            idToken={idToken}
            recordCashOpen={recordCashOpen}
            onRecordCashOpenChange={setRecordCashOpen}
            nudgeSheetOpen={nudgeSheetOpen}
            onNudgeSheetOpenChange={setNudgeSheetOpen}
          />
        )}

        {tab === 'PAYOUTS' && (
          <FlowDashboardPayouts flowId={flow.id} idToken={idToken} />
        )}

        {tab === 'UPDATES' && (
          <FlowDashboardUpdates flowId={flow.id} idToken={idToken} />
        )}

        {tab === 'SETTINGS' && (
          <FlowDashboardSettings
            flow={flow}
            collaborators={overview.collaborators}
            idToken={idToken}
          />
        )}
      </div>
    </AppLayout>
  );
}
