'use client';

import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import type { SupportedCurrency } from '@/lib/money';

type MemberDto = components['schemas']['MemberResponseDto'];

interface RosterSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowId: string;
  idToken: string;
  currency: SupportedCurrency;
  isSplit: boolean;
  members: MemberDto[];
  onMembersChanged: (members: MemberDto[]) => void;
}

export function RosterSheet({
  open,
  onOpenChange,
  flowId,
  idToken,
  currency,
  isSplit,
  members,
  onMembersChanged,
}: RosterSheetProps) {
  const { showToast } = useToast();
  const [entryMode, setEntryMode] = useState<'PASTE' | 'SINGLE'>('PASTE');

  // Paste list / CSV state
  const [rawText, setRawText] = useState('');
  const [preview, setPreview] = useState<{
    importToken: string;
    validRows: Array<{ row: number; name: string; contact: string | null; shareKobo: string | null }>;
    errors: Array<{ row: number; field: string; message: string }>;
  } | null>(null);

  // Single member add state
  const [singleName, setSingleName] = useState('');
  const [singleContact, setSingleContact] = useState('');
  const [singleAmount, setSingleAmount] = useState('');

  const validateMutation = useMutation({
    mutationFn: async () => {
      const client = createAuthedClient(idToken);
      const res = await client.POST('/flows/{id}/members/csv-validate', {
        params: { path: { id: flowId } },
        body: { text: rawText, requireShare: isSplit },
      });
      if (!res.response.ok) {
        const body = await res.response.clone().json().catch(() => null);
        throw new Error(extractApiError(body));
      }
      return (await res.response.clone().json()) as NonNullable<typeof preview>;
    },
    onSuccess: (data) => setPreview(data),
    onError: (err) => showToast(extractApiError(err)),
  });

  const commitMutation = useMutation({
    mutationFn: async (importToken: string) => {
      const client = createAuthedClient(idToken);
      const res = await client.POST('/flows/{id}/members/csv-commit', {
        params: { path: { id: flowId } },
        body: { importToken },
      });
      if (!res.response.ok) {
        const body = await res.response.clone().json().catch(() => null);
        throw new Error(extractApiError(body));
      }
      return (await res.response.clone().json()) as { inserted: number; members: MemberDto[] };
    },
    onSuccess: (data) => {
      onMembersChanged([...members, ...data.members]);
      setRawText('');
      setPreview(null);
      showToast(`Added ${data.inserted} member${data.inserted === 1 ? '' : 's'}`);
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const addOneMutation = useMutation({
    mutationFn: async () => {
      const client = createAuthedClient(idToken);
      const shareMinor =
        singleAmount.trim().length > 0
          ? (BigInt(Math.round(Number(singleAmount))) * 100n).toString()
          : undefined;
      const res = await client.POST('/flows/{id}/members', {
        params: { path: { id: flowId } },
        body: {
          name: singleName.trim(),
          contact: singleContact.trim() || undefined,
          shareKobo: shareMinor ?? null,
        },
      });
      return unwrapApi(res);
    },
    onSuccess: (created) => {
      if (created) {
        onMembersChanged([...members, created]);
      }
      setSingleName('');
      setSingleContact('');
      setSingleAmount('');
      showToast('Member added');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const removeMutation = useMutation({
    mutationFn: async (memberId: string) => {
      const res = await createAuthedClient(idToken).DELETE('/flows/{id}/members/{memberId}', {
        params: { path: { id: flowId, memberId } },
      });
      if (!res.response.ok) {
        const body = await res.response.clone().json().catch(() => null);
        throw new Error(extractApiError(body));
      }
      return memberId;
    },
    onSuccess: (removedId) => {
      onMembersChanged(members.filter((m) => m.id !== removedId));
      showToast('Member removed');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={isSplit ? 'Manage Split Roster' : 'Expected Contributors (Optional)'}
      description={
        isSplit
          ? 'Paste a WhatsApp list, upload CSV rows, or add members one by one.'
          : 'Optionally list people you want to nudge personally on WhatsApp.'
      }
      footer={
        <Button className="w-full" onClick={() => onOpenChange(false)}>
          Done ({members.length} added)
        </Button>
      }
    >
      <div className="space-y-5">
        <SegmentedControl
          ariaLabel="Roster entry method"
          value={entryMode}
          onChange={setEntryMode}
          options={[
            { value: 'PASTE', label: 'Paste list / CSV' },
            { value: 'SINGLE', label: 'Add one by one' },
          ]}
        />

        {entryMode === 'PASTE' ? (
          <div className="space-y-3">
            <label htmlFor="roster-paste" className="block text-xs font-medium text-ink-600">
              One person per line (`Name Contact Amount`), e.g. `Ade 08012345678 5000`
            </label>
            <textarea
              id="roster-paste"
              rows={5}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setPreview(null);
              }}
              placeholder={'Ade 08012345678 5000\nAmina amina@example.com 10000'}
              className="w-full rounded-[12px] border border-line bg-surface p-3 text-sm text-ink-950 placeholder:text-ink-400 focus:border-river-700 focus:outline-none"
            />
            <Button
              variant="secondary"
              className="w-full"
              disabled={rawText.trim().length === 0}
              loading={validateMutation.isPending}
              onClick={() => validateMutation.mutate()}
            >
              Validate list
            </Button>

            {preview && (
              <div className="space-y-3 rounded-2xl border border-line bg-surface-2 p-3.5 text-xs">
                {preview.errors.length > 0 && (
                  <div className="space-y-1.5 text-danger">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-4 w-4" />
                      {preview.errors.length} row issue(s) — fix above and re-validate
                    </p>
                    {preview.errors.map((e) => (
                      <p key={`${e.row}-${e.field}`}>
                        Row {e.row} ({e.field}): {e.message}
                      </p>
                    ))}
                  </div>
                )}

                {preview.validRows.length > 0 && (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 font-semibold text-success">
                      <CheckCircle2 className="h-4 w-4" />
                      {preview.validRows.length} valid row(s) ready
                    </p>
                    <Button
                      className="w-full"
                      loading={commitMutation.isPending}
                      onClick={() => commitMutation.mutate(preview.importToken)}
                    >
                      Add {preview.validRows.length} member(s)
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <Field
              label="Full name"
              value={singleName}
              onChange={(e) => setSingleName(e.target.value)}
              placeholder="Tunde Bakare"
            />
            <Field
              label="Phone or email (for personal link)"
              value={singleContact}
              onChange={(e) => setSingleContact(e.target.value)}
              placeholder="+2348012345678"
            />
            <Field
              label={isSplit ? `Share amount (${currency})` : `Expected amount (optional, ${currency})`}
              type="number"
              value={singleAmount}
              onChange={(e) => setSingleAmount(e.target.value)}
              placeholder="5000"
            />
            <Button
              variant="secondary"
              className="w-full"
              disabled={singleName.trim().length < 2 || (isSplit && Number(singleAmount) <= 0)}
              loading={addOneMutation.isPending}
              onClick={() => addOneMutation.mutate()}
            >
              <UserPlus className="h-4 w-4" />
              Add member
            </Button>
          </div>
        )}

        {members.length > 0 && (
          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-xs font-semibold text-ink-600 uppercase">Current list</p>
            <ul className="space-y-2">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-950">{m.name}</p>
                    <p className="truncate text-xs text-ink-600">
                      {m.contact ?? 'No contact'}{' '}
                      {m.shareKobo && (
                        <>
                          · <MoneyAmount minor={m.shareKobo} currency={currency} />
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    onClick={() => removeMutation.mutate(m.id)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-danger/10 hover:text-danger cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
