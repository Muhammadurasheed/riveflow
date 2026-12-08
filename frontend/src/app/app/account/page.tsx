'use client';

import { useMutation } from '@tanstack/react-query';
import { Award, ExternalLink, LockKeyhole, LogOut, Save, ShieldCheck, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { AppLayout } from '@/components/layouts/app-layout';
import { PayoutPinSheet } from '@/components/organiser/payout-pin-sheet';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import { API_BASE_URL, createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';

export default function OrganiserAccountPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const {
    firebaseUser,
    profile,
    profileError,
    idToken,
    loading: authLoading,
    refreshProfile,
    logout,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [pinSheetOpen, setPinSheetOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace('/auth?returnTo=/app/account');
    }
  }, [authLoading, firebaseUser, router]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setPhone(profile.phone ?? '');
    }
  }, [profile]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).PATCH('/users/me', {
        body: {
          displayName: displayName.trim(),
          phone: phone.trim() || undefined,
        },
      });
      return unwrapApi(res);
    },
    onSuccess: async () => {
      await refreshProfile();
      showToast('Account profile updated');
    },
    onError: (err) => showToast(extractApiError(err)),
  });

  if (authLoading || (!firebaseUser && !authLoading)) {
    return (
      <AppLayout>
        <FlowCardSkeleton />
      </AppLayout>
    );
  }

  if (!profile) {
    return (
      <AppLayout>
        <ErrorBoundaryView
          title="Unable to load account details"
          message={
            profileError ??
            `Could not sync your organiser profile with ${API_BASE_URL}. Wait a moment if the backend is waking up and retry.`
          }
          onRetry={() => void refreshProfile()}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
              Account Settings
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-ink-950">
              {profile.displayName}
            </h1>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void logout().then(() => router.push('/'))}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>

        <section className="space-y-4 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div className="flex items-center gap-2 text-sm font-medium text-ink-600">
              <User className="h-4 w-4 text-river-700" />
              <span>{profile.email}</span>
            </div>
            <div className="flex items-center gap-2">
              <StatusPill tone="river" label={profile.kycTier.replace('_', ' ')} />
              {profile.role === 'ADMIN' && <StatusPill tone="verified" label="ADMIN" />}
            </div>
          </div>

          <Field label="Display name">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={80}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
            />
          </Field>

          <Field label="Phone / WhatsApp number">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+2348012345678"
              maxLength={24}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
            />
          </Field>

          <Button
            type="button"
            variant="primary"
            disabled={displayName.trim().length < 2}
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="h-4 w-4" />
            Save Profile
          </Button>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-river-100 text-river-700">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-ink-950">Payout Transaction PIN</h2>
                <StatusPill
                  tone={profile.hasPayoutPin ? 'success' : 'warning'}
                  label={profile.hasPayoutPin ? 'Active' : 'Not set'}
                />
              </div>
              <p className="mt-1 text-xs text-ink-600">
                {profile.hasPayoutPin
                  ? 'Every disbursement requires your 4-digit security PIN.'
                  : 'Create a 4-digit PIN before requesting payouts to your verified bank account.'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant={profile.hasPayoutPin ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => setPinSheetOpen(true)}
          >
            {profile.hasPayoutPin ? 'Change PIN' : 'Create Payout PIN'}
          </Button>
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/app/verify"
            className="flex items-center justify-between rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-1)] hover:border-river-500"
          >
            <div>
              <p className="font-semibold text-ink-950">Trust &amp; Limits</p>
              <p className="text-xs text-ink-600">Upgrade KYC tier for higher payouts</p>
            </div>
            <Award className="h-5 w-5 text-river-700" />
          </Link>

          <Link
            href="/me"
            className="flex items-center justify-between rounded-[20px] border border-line bg-surface p-4 shadow-[var(--shadow-1)] hover:border-river-500"
          >
            <div>
              <p className="font-semibold text-ink-950">Contributor History</p>
              <p className="text-xs text-ink-600">View receipts or erase contributor PII</p>
            </div>
            <ExternalLink className="h-5 w-5 text-river-700" />
          </Link>
        </div>

        {profile.role === 'ADMIN' && (
          <Link
            href="/admin"
            className="flex items-center justify-between rounded-[20px] border border-river-500/35 bg-river-100/50 p-4 text-sm font-semibold text-river-700"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" />
              Open Rive Ops Admin Console
            </span>
            <ExternalLink className="h-4 w-4" />
          </Link>
        )}
      </div>

      <PayoutPinSheet
        open={pinSheetOpen}
        onOpenChange={setPinSheetOpen}
        hasExistingPin={profile.hasPayoutPin}
      />
    </AppLayout>
  );
}
