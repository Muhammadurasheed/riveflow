'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, Lock, ShieldCheck, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { AppLayout } from '@/components/layouts/app-layout';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { StatusPill } from '@/components/ui/status-pill';
import { useToast } from '@/components/ui/toast';
import { API_BASE_URL, createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';

const TIERS = [
  {
    tier: 'TIER_0',
    title: 'Tier 0 · Unverified Account',
    cap: 'Collect up to cap; payouts locked',
    detail: 'Verify your payout bank/MoMo account via Kora in Step 5 to unlock Tier 1.',
  },
  {
    tier: 'TIER_1',
    title: 'Tier 1 · Bank/MoMo Verified',
    cap: 'Up to ₦2,000,000 per payout',
    detail: 'Unlocked automatically once your first Flow resolves a verified destination account.',
  },
  {
    tier: 'TIER_2',
    title: 'Tier 2 · Government / Institutional ID',
    cap: 'Unlimited disbursements + Priority review',
    detail: 'Submit a valid Nigerian NIN, Passport, Driver Licence, or CAC certificate below.',
  },
] as const;

export default function TrustVerificationPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { firebaseUser, idToken, loading: authLoading } = useAuth();

  const [docType, setDocType] = useState<'NIN' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'CAC'>('NIN');
  const [orgName, setOrgName] = useState('');
  const [idLast4, setIdLast4] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace('/auth?returnTo=/app/verify');
    }
  }, [authLoading, firebaseUser, router]);

  const verifyQuery = useQuery({
    queryKey: ['my-verification', idToken],
    enabled: Boolean(idToken),
    queryFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).GET('/users/me/verification');
      return unwrapApi(res);
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      if (!file) throw new Error('Select a clear ID or CAC document image/PDF first.');

      setUploading(true);
      try {
        const client = createAuthedClient(idToken);
        const signed = await unwrapApi(
          await client.POST('/users/me/kyc/sign-upload', {
            body: { mimeType: file.type || 'image/jpeg' },
          }),
        );

        const form = new FormData();
        form.append('file', file);
        form.append('api_key', signed.apiKey);
        form.append('timestamp', String(signed.timestamp));
        form.append('signature', signed.signature);
        form.append('folder', signed.folder);
        form.append('type', signed.deliveryType);

        const upRes = await fetch(
          `https://api.cloudinary.com/v1_1/${signed.cloudName}/auto/upload`,
          { method: 'POST', body: form },
        );
        if (!upRes.ok) {
          throw new Error('Could not upload document to encrypted vault.');
        }
        const uploaded = (await upRes.json()) as { public_id: string };

        return unwrapApi(
          await client.POST('/users/me/kyc', {
            body: {
              documentType: docType,
              cloudinaryId: uploaded.public_id,
              organisationName: orgName.trim() || undefined,
              idLast4: idLast4.trim() || undefined,
            },
          }),
        );
      } finally {
        setUploading(false);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-verification'] });
      setFile(null);
      showToast('Tier 2 documents submitted to Rive Ops review queue');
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

  if (verifyQuery.isError) {
    return (
      <AppLayout>
        <ErrorBoundaryView
          title="Unable to load verification status"
          message={`${extractApiError(verifyQuery.error)} (API: ${API_BASE_URL})`}
          onRetry={() => void verifyQuery.refetch()}
        />
      </AppLayout>
    );
  }

  if (verifyQuery.isLoading || !verifyQuery.data) {
    return (
      <AppLayout>
        <FlowCardSkeleton />
      </AppLayout>
    );
  }

  const status = verifyQuery.data;

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
            Trust &amp; Limits
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-ink-950">
            Organiser Verification ({status.kycTier.replace('_', ' ')})
          </h1>
          <p className="mt-2 text-sm text-ink-600">
            Higher trust tiers unlock larger payout releases without friction while protecting
            contributors.
          </p>
        </div>

        {/* Tier Cards */}
        <div className="space-y-3">
          {TIERS.map((item) => {
            const unlocked =
              status.kycTier === 'TIER_2' ||
              (status.kycTier === 'TIER_1' && item.tier !== 'TIER_2') ||
              item.tier === 'TIER_0';

            return (
              <div
                key={item.tier}
                className={
                  status.kycTier === item.tier
                    ? 'rounded-[20px] border border-river-700 bg-river-100/45 p-5'
                    : 'rounded-[20px] border border-line bg-surface p-5'
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {unlocked ? (
                      <CheckCircle2 className="h-5 w-5 text-success" />
                    ) : (
                      <Lock className="h-5 w-5 text-ink-400" />
                    )}
                    <h2 className="text-base font-semibold text-ink-950">{item.title}</h2>
                  </div>
                  <StatusPill
                    tone={status.kycTier === item.tier ? 'success' : unlocked ? 'river' : 'muted'}
                    label={item.cap}
                  />
                </div>
                <p className="mt-2 text-sm text-ink-600">{item.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Tier 2 Submission Form */}
        {status.kycTier !== 'TIER_2' && (
          <section className="space-y-4 rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-1)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-river-700" />
                <h2 className="text-lg font-semibold text-ink-950">
                  Apply for Tier 2 (Unlimited Payouts)
                </h2>
              </div>
              {status.latestSubmissionStatus === 'KYC_TIER2_SUBMITTED' && (
                <StatusPill tone="warning" label="Under Ops Review" />
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Document type">
                <select
                  value={docType}
                  onChange={(e) =>
                    setDocType(e.target.value as 'NIN' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'CAC')
                  }
                  className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3 text-sm text-ink-950"
                >
                  <option value="NIN">Nigerian NIN Slip / Card</option>
                  <option value="PASSPORT">International Passport</option>
                  <option value="DRIVERS_LICENSE">Driver&apos;s Licence</option>
                  <option value="CAC">CAC Certificate / School Registration</option>
                </select>
              </Field>

              <Field label="Last 4 digits (optional)">
                <input
                  type="text"
                  value={idLast4}
                  onChange={(e) => setIdLast4(e.target.value)}
                  maxLength={8}
                  placeholder="7890"
                  className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
                />
              </Field>
            </div>

            <Field label="Organisation / School / Hospital Name (if applicable)">
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. LUTH Support Committee"
                className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950"
              />
            </Field>

            <Field
              label="Upload Document (JPG, PNG, WebP, or PDF max 10MB)"
              hint="Stored encrypted with restricted reviewer delivery and never displayed publicly."
            >
              <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2 px-4 text-sm font-medium text-ink-950 hover:border-river-500">
                <Upload className="h-4 w-4 text-river-700" />
                <span>{file ? file.name : 'Choose ID / CAC file…'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>
            </Field>

            <Button
              type="button"
              variant="primary"
              disabled={!file}
              loading={uploading || submitMutation.isPending}
              onClick={() => submitMutation.mutate()}
            >
              <ShieldCheck className="h-4 w-4" />
              Submit for Tier 2 Review
            </Button>
          </section>
        )}
      </div>
    </AppLayout>
  );
}
