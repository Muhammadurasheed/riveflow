'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatRelativeTime } from '@/lib/flow-helpers';

type FlowUpdateResponseDto = components['schemas']['FlowUpdateResponseDto'];

export function FlowDashboardUpdates({
  flowId,
  idToken,
}: {
  flowId: string;
  idToken: string;
}) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [body, setBody] = useState('');
  const [notifyContributors, setNotifyContributors] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<FlowUpdateResponseDto | null>(null);

  const updatesQuery = useQuery({
    queryKey: ['flow-updates', flowId, idToken],
    queryFn: async () => {
      const res = await createAuthedClient(idToken).GET('/flows/{id}/updates', {
        params: { path: { id: flowId } },
      });
      return unwrapApi(res);
    },
  });

  const postMutation = useMutation({
    mutationFn: async () => {
      const res = await createAuthedClient(idToken).POST('/flows/{id}/updates', {
        params: { path: { id: flowId } },
        body: { body: body.trim(), notifyContributors },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-updates', flowId] });
      setBody('');
      showToast('Update published');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const tombstoneMutation = useMutation({
    mutationFn: async (updateId: string) => {
      const res = await createAuthedClient(idToken).DELETE(
        '/flows/{id}/updates/{updateId}',
        { params: { path: { id: flowId, updateId } } },
      );
      return unwrapApi(res);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flow-updates', flowId] });
      setDeleteTarget(null);
      showToast('Update removed (tombstone recorded)');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const updates = updatesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
        <h2 className="text-sm font-semibold text-ink-950">Post a transparent update</h2>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={800}
          placeholder="Share progress, uploaded hospital bills, or event timings…"
          className="w-full rounded-[12px] border border-line bg-surface p-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Switch
            checked={notifyContributors}
            onCheckedChange={setNotifyContributors}
            label="Email contributors who gave an email"
          />
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={body.trim().length < 3}
            loading={postMutation.isPending}
            onClick={() => postMutation.mutate()}
          >
            <Send className="h-4 w-4" />
            Publish update
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-ink-600 uppercase">
          Update History ({updates.length})
        </h2>
        {updates.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-600">
            No updates posted yet.
          </p>
        ) : (
          <div className="space-y-3">
            {updates.map((u) => (
              <article
                key={u.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-1)]"
              >
                <div className="space-y-1">
                  <p className={u.isDeleted ? 'italic text-ink-400 text-sm' : 'text-sm text-ink-950'}>
                    {u.body}
                  </p>
                  <p className="text-xs text-ink-400">
                    {formatRelativeTime(u.createdAt)}
                    {u.isSystem ? ' · System log' : ''}
                  </p>
                </div>

                {!u.isDeleted && !u.isSystem && (
                  <button
                    type="button"
                    aria-label="Remove update"
                    onClick={() => setDeleteTarget(u)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-surface-2 hover:text-danger cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Remove this update?"
        description="To protect ledger accountability, removing an update leaves a visible “[Update removed by organiser]” tombstone."
        confirmLabel="Remove Update"
        loading={tombstoneMutation.isPending}
        onConfirm={() => deleteTarget && tombstoneMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
