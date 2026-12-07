'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  Bell,
  CalendarClock,
  Check,
  Download,
  ExternalLink,
  RotateCcw,
  Search,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { RosterSheet } from '@/components/wizard/roster-sheet';
import { AmountInput } from '@/components/ui/amount-input';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import {
  API_BASE_URL,
  createAuthedClient,
  extractApiError,
  unwrapApi,
} from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

type FlowDto = components['schemas']['FlowResponseDto'];
type OrganiserContributionItemDto =
  components['schemas']['OrganiserContributionItemDto'];
type BulkNudgeItemDto = components['schemas']['BulkNudgeItemDto'];

interface FlowDashboardPeopleProps {
  flow: FlowDto;
  idToken: string;
  initialSubTab?: 'contributors' | 'roster' | 'pledges';
  recordCashOpen: boolean;
  onRecordCashOpenChange: (open: boolean) => void;
  nudgeSheetOpen: boolean;
  onNudgeSheetOpenChange: (open: boolean) => void;
}

export function FlowDashboardPeople({
  flow,
  idToken,
  initialSubTab = 'contributors',
  recordCashOpen,
  onRecordCashOpenChange,
  nudgeSheetOpen,
  onNudgeSheetOpenChange,
}: FlowDashboardPeopleProps) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const currency = (flow.currency as SupportedCurrency) || 'NGN';

  const [subTab, setSubTab] = useState<'contributors' | 'roster' | 'pledges'>(
    initialSubTab,
  );
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'KORA' | 'CASH_RECORDED'>('ALL');
  const [search, setSearch] = useState('');
  const [rosterOpen, setRosterOpen] = useState(false);

  // Record Cash form state
  const [cashAmountMinor, setCashAmountMinor] = useState('500000');
  const [cashName, setCashName] = useState('');
  const [cashNote, setCashNote] = useState('');
  const [cashMemberId, setCashMemberId] = useState('');

  // Reverse Cash confirmation state
  const [reverseTarget, setReverseTarget] =
    useState<OrganiserContributionItemDto | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const contribsQuery = useQuery({
    queryKey: ['flow-contributions', flow.id, sourceFilter, search, idToken],
    queryFn: async () => {
      const res = await createAuthedClient(idToken).GET('/flows/{id}/contributions', {
        params: {
          path: { id: flow.id },
          query: {
            limit: '50',
            ...(sourceFilter !== 'ALL' ? { source: sourceFilter } : {}),
            ...(search.trim() ? { q: search.trim() } : {}),
          },
        },
      });
      return unwrapApi(res);
    },
  });

  const membersQuery = useQuery({
    queryKey: ['flow-members', flow.id, idToken],
    queryFn: async () => {
      const res = await createAuthedClient(idToken).GET('/flows/{id}/members', {
        params: { path: { id: flow.id } },
      });
      return unwrapApi(res);
    },
  });

  const pledgesQuery = useQuery({
    queryKey: ['flow-pledges', flow.id, idToken],
    queryFn: async () => {
      const res = await createAuthedClient(idToken).GET('/flows/{id}/pledges', {
        params: { path: { id: flow.id } },
      });
      return unwrapApi(res);
    },
  });

  const bulkNudgeQuery = useQuery({
    queryKey: ['flow-bulk-nudge', flow.id, idToken],
    enabled: nudgeSheetOpen,
    queryFn: async () => {
      const res = await createAuthedClient(idToken).GET('/flows/{id}/members/nudge-list', {
        params: { path: { id: flow.id } },
      });
      return unwrapApi(res);
    },
  });

  const recordCashMutation = useMutation({
    mutationFn: async () => {
      const res = await createAuthedClient(idToken).POST('/flows/{id}/cash', {
        params: { path: { id: flow.id } },
        body: {
          amountKobo: BigInt(cashAmountMinor || '0').toString(),
          displayName: cashName.trim(),
          note: cashNote.trim() || undefined,
          flowMemberId: cashMemberId || undefined,
        },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      void queryClient.invalidateQueries({ queryKey: ['flow-contributions', flow.id] });
      void queryClient.invalidateQueries({ queryKey: ['flow-members', flow.id] });
      setCashName('');
      setCashNote('');
      setCashMemberId('');
      onRecordCashOpenChange(false);
      showToast('Cash contribution logged');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const reverseCashMutation = useMutation({
    mutationFn: async () => {
      if (!reverseTarget) throw new Error('No cash entry selected');
      const res = await createAuthedClient(idToken).POST(
        '/flows/{id}/cash/{contributionId}/reverse',
        {
          params: { path: { id: flow.id, contributionId: reverseTarget.id } },
          body: { reason: reverseReason.trim() },
        },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      void queryClient.invalidateQueries({ queryKey: ['flow-contributions', flow.id] });
      void queryClient.invalidateQueries({ queryKey: ['flow-members', flow.id] });
      setReverseTarget(null);
      setReverseReason('');
      showToast('Compensating ledger adjustment saved');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const nudgeMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      const res = await createAuthedClient(idToken).POST(
        '/flows/{id}/members/{memberId}/nudge',
        { params: { path: { id: flow.id, memberId } } },
      );
      return unwrapApi(res);
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['flow-members', flow.id] });
      void queryClient.invalidateQueries({ queryKey: ['flow-bulk-nudge', flow.id] });
      if (data?.waMeUrl) {
        window.open(data.waMeUrl, '_blank', 'noopener,noreferrer');
      }
      showToast('Nudge logged (24h cooldown active)');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const updatePledgeMutation = useMutation({
    mutationFn: async (params: {
      pledgeId: string;
      status: 'OPEN' | 'FULFILLED' | 'LAPSED';
    }) => {
      const res = await createAuthedClient(idToken).PATCH('/flows/{id}/pledges/{pledgeId}', {
        params: { path: { id: flow.id, pledgeId: params.pledgeId } },
        body: { status: params.status },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-pledges', flow.id] });
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      showToast('Pledge updated');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const handleExportCsv = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/flows/${flow.id}/export.csv`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const csv = await res.text();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${flow.slug}-contributions.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Privacy-safe CSV exported');
    } catch {
      showToast('Could not export CSV right now');
    }
  };

  const contribs = contribsQuery.data?.items ?? [];
  const members = membersQuery.data ?? [];
  const pledges = pledgesQuery.data ?? [];
  const nudgeItems: BulkNudgeItemDto[] = bulkNudgeQuery.data ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="People view"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'contributors', label: `Payments (${contribs.length})` },
            { value: 'roster', label: `Roster (${members.length})` },
            { value: 'pledges', label: `Pledges (${pledges.length})` },
          ]}
        />

        <div className="flex flex-wrap gap-2">
          {subTab === 'contributors' && (
            <>
              <Button type="button" variant="secondary" size="sm" onClick={() => void handleExportCsv()}>
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onRecordCashOpenChange(true)}
              >
                <Banknote className="h-4 w-4" />
                Record Cash
              </Button>
            </>
          )}
          {subTab === 'roster' && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onNudgeSheetOpenChange(true)}
              >
                <Bell className="h-4 w-4" />
                Bulk Nudge
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setRosterOpen(true)}
              >
                <UserPlus className="h-4 w-4" />
                Manage Roster
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Sub-tab 1: Contributors */}
      {subTab === 'contributors' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reference, receipt, or public name…"
                className="min-h-11 w-full rounded-[12px] border border-line bg-surface pr-3.5 pl-10 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5">
              {(['ALL', 'KORA', 'CASH_RECORDED'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setSourceFilter(src)}
                  className={
                    sourceFilter === src
                      ? 'min-h-10 rounded-full bg-river-700 px-3.5 text-xs font-semibold text-white cursor-pointer'
                      : 'min-h-10 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink-600 cursor-pointer'
                  }
                >
                  {src === 'ALL' ? 'All' : src === 'KORA' ? 'Kora online' : 'Cash logged'}
                </button>
              ))}
            </div>
          </div>

          {contribs.length === 0 ? (
            <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-600">
              No matching contributions yet.
            </p>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-surface">
              {contribs.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-950">{item.displayName}</span>
                      <StatusPill
                        tone={item.source === 'CASH_RECORDED' ? 'warning' : 'success'}
                        label={item.source === 'CASH_RECORDED' ? 'Cash' : item.paymentChannel ?? 'Kora'}
                      />
                      {item.amountMismatchFlag && (
                        <StatusPill tone="danger" label="Mismatch flagged" iconOverride="alert" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink-400 tabular-nums">
                      {item.reference} · {item.receiptCode}
                      {item.email ? ` · ${item.email}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-ink-950 tabular-nums">
                      <MoneyAmount minor={item.amountKobo} currency={currency} />
                    </span>
                    {item.source === 'CASH_RECORDED' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReverseTarget(item)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reverse
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Roster & Nudges */}
      {subTab === 'roster' && (
        <div className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-surface">
          {members.length === 0 ? (
            <p className="p-5 text-sm text-ink-600">
              No expected roster added yet. Tap <strong>Manage Roster</strong> to paste or upload.
            </p>
          ) : (
            members.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink-950">{m.name}</span>
                    <StatusPill
                      tone={
                        m.status === 'CLEARED' || m.status === 'OVERPAID'
                          ? 'success'
                          : m.status === 'PARTIAL'
                            ? 'river'
                            : 'muted'
                      }
                      label={m.status}
                    />
                  </div>
                  <p className="mt-1 text-xs text-ink-600 tabular-nums">
                    Paid <MoneyAmount minor={m.paidKobo} currency={currency} />
                    {m.shareKobo ? (
                      <>
                        {' '}
                        of <MoneyAmount minor={m.shareKobo} currency={currency} />
                      </>
                    ) : null}
                    {m.contact ? ` · ${m.contact}` : ''}
                  </p>
                </div>

                {(m.status === 'OWING' || m.status === 'PARTIAL') && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={nudgeMemberMutation.isPending}
                    onClick={() => nudgeMemberMutation.mutate(m.id)}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    Nudge (WhatsApp)
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Sub-tab 3: Pledges */}
      {subTab === 'pledges' && (
        <div className="space-y-3">
          {pledges.length === 0 ? (
            <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-600">
              No pledges made yet. Public visitors can click &ldquo;Make a pledge&rdquo; on your Flow page.
            </p>
          ) : (
            pledges.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-sun/35 bg-sun/8 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink-950">{p.name}</span>
                    <StatusPill
                      tone={
                        p.status === 'FULFILLED'
                          ? 'success'
                          : p.status === 'LAPSED'
                            ? 'danger'
                            : 'warning'
                      }
                      label={p.status}
                    />
                  </div>
                  <p className="mt-1 flex items-center gap-2 text-xs text-ink-600 tabular-nums">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Due {formatShortDate(p.promisedFor)} · {p.contact}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="mr-2 text-sm font-bold text-ink-950 tabular-nums">
                    <MoneyAmount minor={p.amountKobo} currency={currency} />
                  </span>
                  {p.status === 'OPEN' && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          updatePledgeMutation.mutate({
                            pledgeId: p.id,
                            status: 'FULFILLED',
                          })
                        }
                      >
                        <Check className="h-3.5 w-3.5" />
                        Fulfilled
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          updatePledgeMutation.mutate({
                            pledgeId: p.id,
                            status: 'LAPSED',
                          })
                        }
                      >
                        Lapsed
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Record Cash Sheet */}
      <ResponsiveSheet
        open={recordCashOpen}
        onOpenChange={onRecordCashOpenChange}
        title="Record Offline Cash"
        description="Logged under Cash recorded and separated cleanly from your settled Kora payout balance."
        footer={
          <Button
            type="button"
            variant="primary"
            className="w-full"
            loading={recordCashMutation.isPending}
            onClick={() => recordCashMutation.mutate()}
          >
            Save Cash Entry
          </Button>
        }
      >
        <div className="space-y-4">
          <AmountInput
            label="Cash received"
            valueMinor={cashAmountMinor}
            onChangeMinor={setCashAmountMinor}
            currency={currency}
          />
          <Field label="From (name)" required>
            <input
              type="text"
              value={cashName}
              onChange={(e) => setCashName(e.target.value)}
              placeholder="e.g. Uncle Wale (Envelope)"
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
            />
          </Field>
          {members.length > 0 && (
            <Field label="Credit to roster member (optional)">
              <select
                value={cashMemberId}
                onChange={(e) => setCashMemberId(e.target.value)}
                className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3 text-sm text-ink-950"
              >
                <option value="">None (general pot)</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Note (optional)">
            <input
              type="text"
              value={cashNote}
              onChange={(e) => setCashNote(e.target.value)}
              placeholder="Handed over at meeting"
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
            />
          </Field>
        </div>
      </ResponsiveSheet>

      {/* Bulk WhatsApp Nudge Sheet */}
      <ResponsiveSheet
        open={nudgeSheetOpen}
        onOpenChange={onNudgeSheetOpenChange}
        title="Bulk WhatsApp Nudge"
        description="Respects RiveFlow's strict 1 nudge per 24h anti-spam rule."
      >
        {nudgeItems.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface-2 p-4 text-sm text-ink-600">
            Everyone on the roster is currently cleared or excused.
          </p>
        ) : (
          <div className="space-y-2.5">
            {nudgeItems.map((item, idx) => (
              <div
                key={item.memberId}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink-950">
                    #{idx + 1} · {item.name}
                  </p>
                  <p className="text-xs text-ink-600 tabular-nums">
                    Owing <MoneyAmount minor={item.owingKobo} currency={currency} />
                  </p>
                </div>
                {item.eligible ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    loading={nudgeMemberMutation.isPending}
                    onClick={() => nudgeMemberMutation.mutate(item.memberId)}
                  >
                    Send WA
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <StatusPill tone="muted" label="24h cooldown" />
                )}
              </div>
            ))}
          </div>
        )}
      </ResponsiveSheet>

      {/* Reverse Cash Sheet */}
      <ResponsiveSheet
        open={Boolean(reverseTarget)}
        onOpenChange={(o) => !o && setReverseTarget(null)}
        title="Reverse Cash via Ledger Adjustment"
        description="Original ledger entries are immutable. RiveFlow writes a compensating debit entry with your reason."
        footer={
          <Button
            type="button"
            variant="danger"
            className="w-full"
            loading={reverseCashMutation.isPending}
            onClick={() => {
              if (reverseReason.trim().length < 5) {
                showToast('Enter at least 5 characters explaining the reversal');
                return;
              }
              reverseCashMutation.mutate();
            }}
          >
            Post Adjustment Entry
          </Button>
        }
      >
        <div className="space-y-4">
          {reverseTarget && (
            <div className="rounded-2xl border border-line bg-surface-2 p-3.5 text-sm">
              <p className="font-semibold text-ink-950">{reverseTarget.displayName}</p>
              <p className="mt-1 text-xs text-ink-600 tabular-nums">
                Amount: <MoneyAmount minor={reverseTarget.amountKobo} currency={currency} /> ·{' '}
                {reverseTarget.reference}
              </p>
            </div>
          )}
          <Field label="Reason for reversal" required>
            <input
              type="text"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="e.g. Entered 50,000 instead of 5,000"
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
            />
          </Field>
        </div>
      </ResponsiveSheet>

      <RosterSheet
        open={rosterOpen}
        onOpenChange={(o) => {
          setRosterOpen(o);
          if (!o) {
            void queryClient.invalidateQueries({ queryKey: ['flow-members', flow.id] });
          }
        }}
        flowId={flow.id}
        idToken={idToken}
        currency={currency}
        isSplit={flow.type === 'SPLIT'}
        members={members}
        onMembersChanged={(next) => {
          queryClient.setQueryData(['flow-members', flow.id, idToken], next);
        }}
      />
    </div>
  );
}
