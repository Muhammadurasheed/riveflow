'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ExternalLink,
  Mail,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PublicLayout } from '@/components/layouts/public-layout';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { MoneyAmount } from '@/components/ui/money-amount';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import { apiClient, extractApiError, unwrapApi } from '@/lib/api/client';
import { formatShortDate } from '@/lib/flow-helpers';
import type { SupportedCurrency } from '@/lib/money';

function MeHistoryContent() {
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const token = searchParams.get('token')?.trim() ?? '';

  const [email, setEmail] = useState('');
  const [linkSent, setLinkSent] = useState(false);
  const [anonymized, setAnonymized] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const historyQuery = useQuery({
    queryKey: ['public-me', token],
    enabled: Boolean(token) && !anonymized,
    retry: false,
    queryFn: async () => {
      const res = await apiClient.GET('/public/me', {
        params: { query: { token } },
      });
      return unwrapApi(res);
    },
  });

  const magicMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.POST('/public/me/magic-link', {
        body: { email: email.trim().toLowerCase() },
      });
      return unwrapApi(res);
    },
    onSuccess: () => {
      setLinkSent(true);
      showToast('Check your email inbox');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  const anonymizeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.POST('/public/me/anonymize', {
        params: { query: { token } },
        body: { confirmation: 'DELETE_MY_DATA' },
      });
      return unwrapApi(res);
    },
    onSuccess: (data) => {
      setConfirmDelete(false);
      setAnonymized(true);
      showToast(`Removed PII from ${data?.recordsUpdated ?? 0} contributions`);
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  if (anonymized) {
    return (
      <div className="space-y-4 rounded-[24px] border border-success/35 bg-surface p-6 text-center shadow-[var(--shadow-2)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/12 text-success">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-semibold text-ink-950">
          Your personal data has been erased
        </h1>
        <p className="text-sm text-ink-600">
          Your email, display name, and notes have been removed across past contributions.
          Immutable financial ledger figures remain accurate without identifying you.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-river-700 px-6 text-sm font-semibold text-white"
        >
          Return home
        </Link>
      </div>
    );
  }

  if (token) {
    if (historyQuery.isLoading) {
      return <FlowCardSkeleton />;
    }

    if (historyQuery.error || !historyQuery.data) {
      return (
        <div className="space-y-4 rounded-[24px] border border-line bg-surface p-6 text-center shadow-[var(--shadow-1)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sun/15 text-sun">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-ink-950">
            Magic link expired or invalid
          </h1>
          <p className="text-sm text-ink-600">
            For your privacy, receipt links expire after 30 minutes. Request a fresh link below.
          </p>
          <Link
            href="/me"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-river-700 px-6 text-sm font-semibold text-white"
          >
            Request new link
          </Link>
        </div>
      );
    }

    const history = historyQuery.data;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
              Contributor History
            </p>
            <h1 className="font-display text-3xl font-semibold text-ink-950">
              {history.email}
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              {history.count} verified {history.count === 1 ? 'contribution' : 'contributions'}
            </p>
          </div>

          {history.count > 0 && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="h-4 w-4" />
              Delete my personal data
            </Button>
          )}
        </div>

        {history.items.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-600">
            No confirmed receipts found for {history.email}.
          </p>
        ) : (
          <div className="space-y-3">
            {history.items.map((item) => (
              <article
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-1)]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/f/${encodeURIComponent(item.flowSlug)}`}
                      className="font-semibold text-ink-950 hover:text-river-700"
                    >
                      {item.flowTitle}
                    </Link>
                    <StatusPill tone="muted" label={item.identityMode} />
                  </div>
                  <p className="mt-1 text-xs text-ink-400 tabular-nums">
                    {formatShortDate(item.paidAt)} · {item.reference}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-base font-bold text-ink-950 tabular-nums">
                    <MoneyAmount
                      minor={item.amountKobo}
                      currency={(item.currency as SupportedCurrency) || 'NGN'}
                    />
                  </span>
                  <Link
                    href={`/r/${encodeURIComponent(item.receiptCode)}`}
                    className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-river-700 hover:underline"
                  >
                    Receipt
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="Erase your personal details?"
          description="This permanently removes your email, display name, and notes from past contributions across RiveFlow. Immutable ledger totals stay balanced for group audits."
          confirmLabel="Delete my personal data"
          loading={anonymizeMutation.isPending}
          onConfirm={() => anonymizeMutation.mutate()}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-6 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-2)]">
      <div>
        <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
          Zero-Account Receipts
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink-950">
          My Contributions
        </h1>
        <p className="mt-2 text-sm text-ink-600">
          Enter the email you used when contributing to view all verified receipts or erase your
          personal data.
        </p>
      </div>

      {linkSent ? (
        <div className="space-y-3 rounded-2xl border border-river-500/30 bg-river-100/60 p-4 text-sm text-ink-950">
          <div className="flex items-center gap-2 font-semibold text-river-700">
            <Mail className="h-4 w-4" />
            Magic link queued for {email}
          </div>
          <p className="text-xs text-ink-600">
            Check your inbox for a one-time link valid for 30 minutes (or check backend server logs
            if running locally without `RESEND_API_KEY`).
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            magicMutation.mutate();
          }}
          className="space-y-4"
        >
          <Field label="Contributor email" required>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={!email.includes('@')}
            loading={magicMutation.isPending}
          >
            <Mail className="h-4 w-4" />
            Send magic link
          </Button>
        </form>
      )}
    </div>
  );
}

export default function MeContributionsPage() {
  return (
    <PublicLayout>
      <Suspense fallback={<FlowCardSkeleton />}>
        <MeHistoryContent />
      </Suspense>
    </PublicLayout>
  );
}
