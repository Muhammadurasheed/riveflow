'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, PauseCircle, PlayCircle, Save, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StatusPill } from '@/components/ui/status-pill';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type FlowDto = components['schemas']['FlowResponseDto'];
type CollaboratorDto = components['schemas']['FlowCollaboratorDto'];
type LedgerVisibility = FlowDto['ledgerVisibility'];

export function FlowDashboardSettings({
  flow,
  collaborators,
  idToken,
}: {
  flow: FlowDto;
  collaborators: CollaboratorDto[];
  idToken: string;
}) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState(flow.title);
  const [story, setStory] = useState(flow.story);
  const [visibility, setVisibility] = useState<LedgerVisibility>(flow.ledgerVisibility);
  const [showRoster, setShowRoster] = useState(flow.showRoster);
  const [showMessages, setShowMessages] = useState(flow.showMessages);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'CO_ORGANISER' | 'CO_SIGNER'>('CO_SIGNER');
  const [confirmClose, setConfirmClose] = useState(false);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const res = await createAuthedClient(idToken).PATCH('/flows/{id}', {
        params: { path: { id: flow.id } },
        body: {
          title: title.trim(),
          story: story.trim(),
          ledgerVisibility: visibility,
          showRoster,
          showMessages,
        },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      void queryClient.invalidateQueries({ queryKey: ['flow-updates', flow.id] });
      showToast(
        flow.firstPaymentAt
          ? 'Settings updated & logged publicly'
          : 'Settings saved',
      );
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const pauseResumeMutation = useMutation({
    mutationFn: async () => {
      const client = createAuthedClient(idToken);
      const res =
        flow.status === 'ACTIVE'
          ? await client.POST('/flows/{id}/pause', { params: { path: { id: flow.id } } })
          : await client.POST('/flows/{id}/resume', { params: { path: { id: flow.id } } });
      return unwrapApi(res);
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      showToast(updated?.status === 'PAUSED' ? 'Flow paused' : 'Flow resumed');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const closeMutation = useMutation({
    mutationFn: async () => {
      const res = await createAuthedClient(idToken).POST('/flows/{id}/close', {
        params: { path: { id: flow.id } },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      setConfirmClose(false);
      showToast('Flow archived & closed');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const inviteMutation = useMutation({
    mutationFn: async () => {
      const res = await createAuthedClient(idToken).POST('/flows/{id}/collaborators', {
        params: { path: { id: flow.id } },
        body: { email: inviteEmail.trim(), role: inviteRole },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      setInviteEmail('');
      showToast('Team invite sent');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const removeCollabMutation = useMutation({
    mutationFn: async (collabId: string) => {
      const res = await createAuthedClient(idToken).DELETE(
        '/flows/{id}/collaborators/{collabId}',
        { params: { path: { id: flow.id, collabId } } },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-overview', flow.id] });
      showToast('Collaborator removed');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink-950">Flow Details & Privacy</h2>
          {flow.firstPaymentAt && (
            <StatusPill tone="river" label="Edits auto-logged publicly" />
          )}
        </div>

        <Field label="Title">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={70}
            className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
          />
        </Field>

        <Field label="Story">
          <textarea
            value={story}
            onChange={(e) => setStory(e.target.value)}
            rows={4}
            maxLength={1200}
            className="w-full rounded-[12px] border border-line bg-surface p-3.5 text-sm text-ink-950"
          />
        </Field>

        <div className="space-y-2">
          <span className="text-sm font-medium text-ink-950">Public ledger visibility</span>
          <SegmentedControl
            ariaLabel="Public ledger visibility"
            value={visibility}
            onChange={setVisibility}
            options={[
              { value: 'FULL', label: 'Full' },
              { value: 'NAMES_ONLY', label: 'Names only' },
              { value: 'AMOUNTS_ONLY', label: 'Amounts only' },
              { value: 'TOTALS_ONLY', label: 'Totals only' },
            ]}
          />
        </div>

        <div className="space-y-3 pt-1">
          <Switch
            checked={showRoster}
            onCheckedChange={setShowRoster}
            label="Show roster status on public Flow page"
          />
          <Switch
            checked={showMessages}
            onCheckedChange={setShowMessages}
            label="Allow contributors to display short notes"
          />
        </div>

        <Button
          type="button"
          variant="primary"
          loading={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
        >
          <Save className="h-4 w-4" />
          Save Changes
        </Button>
      </section>

      {/* Team Collaborators */}
      <section className="space-y-4 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
        <h2 className="text-base font-semibold text-ink-950">Team Collaborators</h2>
        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="teammate@example.com"
            className="min-h-11 min-w-[200px] flex-1 rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
          />
          <select
            value={inviteRole}
            onChange={(e) =>
              setInviteRole(e.target.value as 'CO_ORGANISER' | 'CO_SIGNER')
            }
            className="min-h-11 rounded-[12px] border border-line bg-surface px-3 text-sm text-ink-950"
          >
            <option value="CO_SIGNER">Co-signer (approves payouts)</option>
            <option value="CO_ORGANISER">Co-organiser (cash & roster)</option>
          </select>
          <Button
            type="button"
            variant="secondary"
            disabled={!inviteEmail.includes('@')}
            loading={inviteMutation.isPending}
            onClick={() => inviteMutation.mutate()}
          >
            <UserPlus className="h-4 w-4" />
            Invite
          </Button>
        </div>

        {collaborators.length > 0 && (
          <div className="divide-y divide-line rounded-xl border border-line">
            {collaborators.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <p className="font-medium text-ink-950">{c.inviteEmail}</p>
                  <p className="text-xs text-ink-400">
                    {c.role} · {c.acceptedAt ? 'Joined' : 'Invited'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${c.inviteEmail}`}
                  onClick={() => removeCollabMutation.mutate(c.id)}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink-400 hover:text-danger cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Lifecycle Controls */}
      <section className="space-y-3 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
        <h2 className="text-base font-semibold text-ink-950">Flow Lifecycle</h2>
        <div className="flex flex-wrap gap-3">
          {(flow.status === 'ACTIVE' || flow.status === 'PAUSED') && (
            <Button
              type="button"
              variant="secondary"
              loading={pauseResumeMutation.isPending}
              onClick={() => pauseResumeMutation.mutate()}
            >
              {flow.status === 'ACTIVE' ? (
                <>
                  <PauseCircle className="h-4 w-4" />
                  Pause Contributions
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4" />
                  Resume Contributions
                </>
              )}
            </Button>
          )}
          {flow.status !== 'CLOSED' && flow.status !== 'DRAFT' && (
            <Button
              type="button"
              variant="danger"
              onClick={() => setConfirmClose(true)}
            >
              <Archive className="h-4 w-4" />
              Close Flow Permanently
            </Button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Close this Flow permanently?"
        description="Closed Flows stay archived with public QR receipts intact and cannot accept new contributions. Undisbursed Kora funds must be zero before closing."
        confirmLabel="Close Flow"
        loading={closeMutation.isPending}
        onConfirm={() => closeMutation.mutate()}
      />
    </div>
  );
}
