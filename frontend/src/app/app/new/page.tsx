'use client';

import {
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Lock,
  Sparkles,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { CopyField } from '@/components/riveflow/copy-field';
import { FileDropzone } from '@/components/riveflow/file-dropzone';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { StepWizardShell } from '@/components/riveflow/step-wizard-shell';
import { FlowPreviewPhone } from '@/components/wizard/flow-preview-phone';
import {
  InstitutionCombobox,
  type InstitutionOption,
} from '@/components/wizard/institution-combobox';
import { RosterSheet } from '@/components/wizard/roster-sheet';
import { AmountInput } from '@/components/ui/amount-input';
import { Button } from '@/components/ui/button';
import { Field, SelectField } from '@/components/ui/field';
import { StatusPill } from '@/components/ui/status-pill';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { RIVEFLOW_IMAGES, type RiveFlowImageKey } from '@/lib/images';
import type { SupportedCurrency } from '@/lib/money';
import { cn } from '@/lib/utils';

type FlowDto = components['schemas']['FlowResponseDto'];
type MemberDto = components['schemas']['MemberResponseDto'];
type PayeeDto = components['schemas']['PayeeResponseDto'];

const PAYOUT_DESTINATIONS = [
  {
    id: 'NG_BANK',
    countryCode: 'NG',
    currency: 'NGN',
    rail: 'BANK_ACCOUNT' as const,
    label: 'Nigeria (Banks & MFBs)',
  },
  {
    id: 'KE_BANK',
    countryCode: 'KE',
    currency: 'KES',
    rail: 'BANK_ACCOUNT' as const,
    label: 'Kenya (Bank Account)',
  },
  {
    id: 'KE_MOMO',
    countryCode: 'KE',
    currency: 'KES',
    rail: 'MOBILE_MONEY' as const,
    label: 'Kenya (Mobile Money)',
  },
  {
    id: 'GH_MOMO',
    countryCode: 'GH',
    currency: 'GHS',
    rail: 'MOBILE_MONEY' as const,
    label: 'Ghana (Mobile Money)',
  },
  {
    id: 'ZA_BANK',
    countryCode: 'ZA',
    currency: 'ZAR',
    rail: 'BANK_ACCOUNT' as const,
    label: 'South Africa (Bank Account)',
  },
] as const;

type PayoutDestinationId = (typeof PAYOUT_DESTINATIONS)[number]['id'];

const STEP_TITLES = [
  'Choose Flow type',
  'Tell the story',
  'Money & rules',
  'Privacy & access',
  'Verified payee',
  'Review & publish',
] as const;

const COVER_OPTIONS: Array<{ category: FlowDto['category']; key: RiveFlowImageKey; label: string }> = [
  { category: 'SCHOOL', key: 'i5CoverSchool', label: 'School' },
  { category: 'MEDICAL', key: 'i6CoverMedical', label: 'Medical' },
  { category: 'RENT_BILLS', key: 'i7CoverRent', label: 'Rent & bills' },
  { category: 'EVENT', key: 'i8CoverEvent', label: 'Event' },
  { category: 'COMMUNITY', key: 'i9CoverCommunity', label: 'Community' },
  { category: 'FAMILY', key: 'i10CoverFamily', label: 'Family' },
  { category: 'GROUP_PURCHASE', key: 'i11CoverGroupPurchase', label: 'Group buy' },
  { category: 'OTHER', key: 'i12CoverOther', label: 'Other' },
];

const SUGGESTIONS_BY_CAT: Record<string, string[]> = {
  SCHOOL: ['First Term School Fees', 'Final Year Class Dues'],
  MEDICAL: ['Medical Surgery Support', 'Hospital Treatment Fund'],
  FAMILY: ['End-of-Year Family Party', 'Parents Anniversary Dinner'],
  EVENT: ['Aso-ebi & Group Gift', 'Cohort Reunion Weekend'],
  RENT_BILLS: ['Shared Apartment Service Charge', 'Estate Borehole Upgrade'],
};

function CreateWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const { firebaseUser, profile, idToken, loading: authLoading } = useAuth();

  const initialFlowId = searchParams.get('flowId');
  const initialCategory = (searchParams.get('category') as FlowDto['category']) || 'FAMILY';
  const initialStep = Math.min(6, Math.max(1, Number(searchParams.get('step') ?? '1')));

  const [step, setStep] = useState<number>(initialStep);
  const [flow, setFlow] = useState<FlowDto | null>(null);
  const [members, setMembers] = useState<MemberDto[]>([]);
  const [payee, setPayee] = useState<PayeeDto | null>(null);
  const [saveStatus, setSaveStatus] = useState('Draft ready');
  const [initializing, setInitializing] = useState(true);

  // Interactive sheets
  const [notSureOpen, setNotSureOpen] = useState(false);
  const [helperQ1, setHelperQ1] = useState(false);
  const [helperQ2, setHelperQ2] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [publishedLive, setPublishedLive] = useState(false);
  const [storyTipsOpen, setStoryTipsOpen] = useState(false);
  const [advancedPrivacyOpen, setAdvancedPrivacyOpen] = useState(false);

  // Local editable state synced to PATCH /flows/:id
  const [title, setTitle] = useState('');
  const [story, setStory] = useState('');
  const [category, setCategory] = useState<FlowDto['category']>(initialCategory);
  const [flowType, setFlowType] = useState<FlowDto['type']>('POOL');
  const [currency, setCurrency] = useState<SupportedCurrency>('NGN');
  const [hasTarget, setHasTarget] = useState(true);
  const [targetMinor, setTargetMinor] = useState('50000000'); // ₦500k
  const [deadlinePolicy, setDeadlinePolicy] = useState<FlowDto['deadlinePolicy']>('SOFT_REMINDER');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [overTargetPolicy, setOverTargetPolicy] = useState<FlowDto['overTargetPolicy']>('KEEP_OPEN');
  const [acceptedCurrencies, setAcceptedCurrencies] = useState<SupportedCurrency[]>([
    'NGN',
    'USD',
    'GHS',
    'KES',
  ]);
  const [feePayer, setFeePayer] = useState<FlowDto['feePayer']>('CONTRIBUTOR');
  const [ledgerVisibility, setLedgerVisibility] = useState<FlowDto['ledgerVisibility']>('FULL');
  const [showMessages, setShowMessages] = useState(true);
  const [showRoster, setShowRoster] = useState(false);
  const [passcode, setPasscode] = useState('');

  // Step 5 Payee + Co-signer
  const [payoutDestId, setPayoutDestId] = useState<PayoutDestinationId>('NG_BANK');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [institutionsLoading, setInstitutionsLoading] = useState(false);
  const [institutionsError, setInstitutionsError] = useState<string | null>(null);
  const [institutionsReloadKey, setInstitutionsReloadKey] = useState(0);
  const [resolvingPayee, setResolvingPayee] = useState(false);
  const [cosignerEmail, setCosignerEmail] = useState('');
  const [proofFileName, setProofFileName] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const selectedDestination =
    PAYOUT_DESTINATIONS.find((d) => d.id === payoutDestId) ?? PAYOUT_DESTINATIONS[0];

  const autosaveTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace('/auth?returnTo=/app/new');
    }
  }, [authLoading, firebaseUser, router]);

  // Boot or resume draft
  useEffect(() => {
    if (!idToken) return;
    let active = true;

    async function boot() {
      if (!idToken) return;
      const client = createAuthedClient(idToken);
      try {
        let loaded: FlowDto | undefined;

        if (initialFlowId) {
          const [fRes, mRes, pRes] = await Promise.all([
            client.GET('/flows/{id}', { params: { path: { id: initialFlowId } } }),
            client.GET('/flows/{id}/members', { params: { path: { id: initialFlowId } } }),
            client.GET('/flows/{id}/payee', { params: { path: { id: initialFlowId } } }),
          ]);
          loaded = fRes.data;
          if (active && mRes.data) setMembers(mRes.data);
          if (active && pRes.data) setPayee(pRes.data);
        } else {
          const cRes = await client.POST('/flows', {
            body: { type: 'POOL', category: initialCategory },
          });
          loaded = cRes.data;
        }

        if (active && loaded) {
          setFlow(loaded);
          setFlowType(loaded.type);
          setCategory(loaded.category);
          setTitle(loaded.title === 'Untitled Flow' ? '' : loaded.title);
          setStory(loaded.story);
          setCurrency((loaded.currency as SupportedCurrency) || 'NGN');
          if (initialFlowId) {
            setHasTarget(loaded.targetKobo !== null);
            if (loaded.targetKobo) setTargetMinor(loaded.targetKobo);
          } else {
            // Keep Pool target goal enabled by default so organisers immediately see and set their goal amount
            setHasTarget(true);
          }
          setDeadlinePolicy(loaded.deadlinePolicy);
          setDeadlineDate(loaded.deadlineAt ? loaded.deadlineAt.slice(0, 10) : '');
          setOverTargetPolicy(loaded.overTargetPolicy);
          setAcceptedCurrencies(loaded.acceptedPaymentCurrencies as SupportedCurrency[]);
          setFeePayer(loaded.feePayer);
          setLedgerVisibility(loaded.ledgerVisibility);
          setShowMessages(loaded.showMessages);
          setShowRoster(loaded.showRoster);
        }
      } catch (err) {
        showToast(extractApiError(err));
      } finally {
        if (active) setInitializing(false);
      }
    }

    void boot();
    return () => {
      active = false;
    };
  }, [idToken, initialFlowId, initialCategory, showToast]);

  // Load Kora banks / MFBs / Mobile Money operators when entering Step 5
  useEffect(() => {
    if (step !== 5 || !idToken) return;
    let active = true;
    setInstitutionsLoading(true);
    setInstitutionsError(null);

    const client = createAuthedClient(idToken);
    const req =
      selectedDestination.rail === 'MOBILE_MONEY'
        ? client.GET('/payees/mobile-money', {
            params: { query: { countryCode: selectedDestination.countryCode } },
          })
        : client.GET('/payees/banks', {
            params: { query: { countryCode: selectedDestination.countryCode } },
          });

    req
      .then((res) => {
        if (!active) return;
        if (!res.response.ok || !res.data) {
          setInstitutions([]);
          setInstitutionsError(
            extractApiError(
              res.error,
              'Could not load the verified institution list right now. Tap retry.',
            ),
          );
          return;
        }
        const list = res.data as InstitutionOption[];
        setInstitutions(list);
        setBankCode((current) =>
          list.some((item) => item.code === current) ? current : (list[0]?.code ?? ''),
        );
      })
      .catch(() => {
        if (!active) return;
        setInstitutions([]);
        setInstitutionsError('Could not load banks yet. Check connection and tap retry.');
      })
      .finally(() => {
        if (active) setInstitutionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    step,
    selectedDestination.countryCode,
    selectedDestination.rail,
    idToken,
    institutionsReloadKey,
  ]);

  const flowId = flow?.id ?? null;

  const buildCurrentPatch = useCallback((): components['schemas']['UpdateFlowDto'] => {
    const coverKey = COVER_OPTIONS.find((c) => c.category === category)?.key ?? 'i12CoverOther';
    return {
      type: flowType,
      category,
      title: title.trim() || 'Untitled Flow',
      story,
      coverImageUrl: RIVEFLOW_IMAGES[coverKey].src,
      currency,
      acceptedPaymentCurrencies: acceptedCurrencies,
      targetKobo: hasTarget ? targetMinor : null,
      deadlinePolicy,
      deadlineAt:
        deadlinePolicy !== 'NONE' && deadlineDate
          ? new Date(`${deadlineDate}T23:59:59.000Z`).toISOString()
          : null,
      overTargetPolicy,
      feePayer,
      ledgerVisibility,
      showMessages,
      showRoster,
      passcode: passcode.trim() || null,
    };
  }, [
    flowType,
    category,
    title,
    story,
    currency,
    acceptedCurrencies,
    hasTarget,
    targetMinor,
    deadlinePolicy,
    deadlineDate,
    overTargetPolicy,
    feePayer,
    ledgerVisibility,
    showMessages,
    showRoster,
    passcode,
  ]);

  const persistPatch = useCallback(
    async (patch: components['schemas']['UpdateFlowDto']) => {
      if (!flowId || !idToken) return null;
      setSaveStatus('Saving…');
      try {
        const res = await createAuthedClient(idToken).PATCH('/flows/{id}', {
          params: { path: { id: flowId } },
          body: patch,
        });
        if (res.response.ok && res.data) {
          setFlow(res.data);
          setSaveStatus('Draft saved');
          return res.data;
        }
        setSaveStatus('Save paused');
        return null;
      } catch {
        setSaveStatus('Save paused');
        return null;
      }
    },
    [flowId, idToken],
  );

  // Debounced autosave (depends on buildCurrentPatch + flowId, NOT flow object, so saving never loops)
  useEffect(() => {
    if (initializing || !flowId || !idToken) return;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);

    autosaveTimer.current = window.setTimeout(() => {
      void persistPatch(buildCurrentPatch());
    }, 550);

    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
  }, [initializing, flowId, idToken, buildCurrentPatch, persistPatch]);

  const stepMissingReason = useMemo(() => {
    if (step === 2) {
      if (title.trim().length < 3) return 'Add a short title (at least 3 characters).';
      if (story.trim().length < 10) return 'Write a brief story explaining the purpose.';
    }
    if (step === 3) {
      if (flowType === 'SPLIT' && members.length === 0) {
        return 'Add at least one member to your Split roster.';
      }
      if (hasTarget && BigInt(targetMinor || '0') <= 0n) {
        return 'Enter a target amount or turn off fixed target.';
      }
    }
    return null;
  }, [step, title, story, flowType, members.length, hasTarget, targetMinor]);

  const handleResolvePayee = async () => {
    if (!flow || !idToken || !bankCode || accountNumber.trim().length < 6) return;
    setResolvingPayee(true);
    try {
      const res = await createAuthedClient(idToken).POST('/flows/{id}/payee/resolve', {
        params: { path: { id: flow.id } },
        body: {
          rail: selectedDestination.rail,
          countryCode: selectedDestination.countryCode,
          currency: selectedDestination.currency,
          bankCode,
          accountNumber: accountNumber.trim(),
        },
      });
      const resolved = await unwrapApi(res);
      setPayee(resolved);
      showToast(`Verified: ${resolved.resolvedName}`);
    } catch (err) {
      showToast(extractApiError(err));
    } finally {
      setResolvingPayee(false);
    }
  };

  const handleInviteCosigner = async () => {
    if (!flow || !idToken || !cosignerEmail.includes('@')) return;
    const res = await createAuthedClient(idToken).POST('/flows/{id}/collaborators', {
      params: { path: { id: flow.id } },
      body: { email: cosignerEmail.trim(), role: 'CO_SIGNER' },
    });
    if (!res.response.ok) {
      const body = await res.response.clone().json().catch(() => null);
      showToast(extractApiError(body));
      return;
    }
    setCosignerEmail('');
    showToast('Co-signer invited');
  };

  const handlePublish = async () => {
    if (!flow || !idToken) return;
    setPublishing(true);
    setPublishError(null);
    try {
      if (autosaveTimer.current) {
        window.clearTimeout(autosaveTimer.current);
        autosaveTimer.current = null;
      }
      await persistPatch(buildCurrentPatch());

      const res = await createAuthedClient(idToken).POST('/flows/{id}/publish', {
        params: { path: { id: flow.id } },
      });
      const published = await unwrapApi(res);
      setFlow(published);
      setPublishConfirmOpen(false);
      setPublishedLive(true);
    } catch (err) {
      const msg = extractApiError(err, 'Could not publish this Flow yet. Check required fields.');
      setPublishError(msg);
      showToast(msg);
    } finally {
      setPublishing(false);
    }
  };

  if (publishedLive && flow) {
    const publicLink = `${typeof window !== 'undefined' ? window.location.origin : 'https://riveflow.live'}/f/${flow.slug}?s=link`;
    return (
      <div className="mx-auto flex min-h-screen max-w-[540px] flex-col items-center justify-center bg-paper px-5 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-river-100 text-river-700 ring-8 ring-river-500/15">
          <CheckCircle2 className="h-10 w-10 text-success" strokeWidth={1.75} />
        </div>
        <h1 className="mt-6 font-display text-4xl font-semibold text-ink-950">
          Your Flow is live.
        </h1>
        <p className="mt-2 text-sm text-ink-600">
          Share this private link with your group so anyone can contribute in seconds without signing up.
        </p>
        <div className="mt-6 w-full">
          <CopyField label="Private Flow link" value={publicLink} />
        </div>
        <div className="mt-6 flex w-full flex-col gap-3 sm:flex-row">
          <Button className="flex-1" onClick={() => router.push('/app')}>
            Go to Organiser Home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <StepWizardShell
        step={step}
        totalSteps={6}
        stepTitle={STEP_TITLES[step - 1]}
        saveStatus={saveStatus}
        onBack={step > 1 ? () => setStep((s) => s - 1) : () => router.push('/app')}
        nextLabel={step === 6 ? 'Publish Flow' : 'Continue'}
        nextDisabled={initializing}
        onNext={() => {
          if (stepMissingReason) {
            showToast(stepMissingReason);
            return;
          }
          if (step < 6) {
            setStep((s) => s + 1);
          } else {
            setPublishError(null);
            setPublishConfirmOpen(true);
          }
        }}
      >
        {/* STEP 1: TYPE */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  {
                    type: 'POOL' as const,
                    title: 'Pool',
                    img: RIVEFLOW_IMAGES.i2bPool,
                    desc: 'Open goal where everyone chips in what they can.',
                    examples: 'Hospital bill · End-of-year party · Community project',
                  },
                  {
                    type: 'SPLIT' as const,
                    title: 'Split',
                    img: RIVEFLOW_IMAGES.i2aSplit,
                    desc: 'Known roster where each person owes a defined share.',
                    examples: 'Rent & bills · School fees · Aso-ebi · Group trip',
                  },
                ] as const
              ).map((card) => {
                const active = flowType === card.type;
                return (
                  <button
                    key={card.type}
                    type="button"
                    onClick={() => setFlowType(card.type)}
                    className={cn(
                      'flex flex-col items-start rounded-[22px] border p-5 text-left transition-colors cursor-pointer',
                      active
                        ? 'border-river-700 bg-river-100/70 shadow-[var(--shadow-2)]'
                        : 'border-line bg-surface hover:bg-surface-2',
                    )}
                  >
                    <div className="mb-3 h-24 w-24 overflow-hidden rounded-2xl bg-paper">
                      <Image
                        src={card.img.src}
                        alt={card.img.alt}
                        width={card.img.width}
                        height={card.img.height}
                        className="h-full w-full object-contain"
                        sizes="96px"
                      />
                    </div>
                    <h2 className="text-lg font-semibold text-ink-950">{card.title}</h2>
                    <p className="mt-1 text-sm text-ink-600">{card.desc}</p>
                    <p className="mt-3 text-xs font-medium text-river-700">{card.examples}</p>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setNotSureOpen(true)}
              className="inline-flex min-h-12 items-center gap-2 text-sm font-semibold text-river-700 hover:underline cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
              Not sure which one fits?
            </button>
          </div>
        )}

        {/* STEP 2: STORY & COVER */}
        {step === 2 && (
          <div className="space-y-5">
            <SelectField
              label="Category"
              value={category}
              onChange={(e) => {
                const nextCat = e.target.value as FlowDto['category'];
                setCategory(nextCat);
                if (nextCat === 'MEDICAL') {
                  setLedgerVisibility('FULL');
                }
              }}
            >
              {COVER_OPTIONS.map((opt) => (
                <option key={opt.category} value={opt.category}>
                  {opt.label}
                </option>
              ))}
            </SelectField>

            <div className="space-y-2">
              <Field
                label="Flow title"
                maxLength={70}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="End-of-Year Family Party"
                hint={`${title.length}/70 characters`}
              />
              <div className="flex flex-wrap gap-2">
                {(SUGGESTIONS_BY_CAT[category] ?? ['Shared Group Goal', 'Team Contribution']).map(
                  (chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setTitle(chip)}
                      className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-600 hover:bg-surface-2 cursor-pointer"
                    >
                      {chip}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="flow-story" className="text-sm font-medium text-ink-950">
                  Story & purpose
                </label>
                <button
                  type="button"
                  onClick={() => setStoryTipsOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-river-700 cursor-pointer"
                >
                  What makes a trusted story
                  <ChevronDown className={cn('h-3.5 w-3.5', storyTipsOpen && 'rotate-180')} />
                </button>
              </div>
              {storyTipsOpen && (
                <p className="rounded-xl bg-surface-2 p-3 text-xs leading-relaxed text-ink-600">
                  State plainly what the funds pay for, who is receiving the money, and when it is
                  needed. Specifics build instant confidence.
                </p>
              )}
              <textarea
                id="flow-story"
                rows={4}
                maxLength={1200}
                value={story}
                onChange={(e) => setStory(e.target.value)}
                placeholder="Tell your group what this money covers and when it is due..."
                className="w-full rounded-[12px] border border-line bg-surface p-3.5 text-base text-ink-950 placeholder:text-ink-400 focus:border-river-700 focus:outline-none"
              />
              <p className="text-xs text-ink-400 tabular-nums">{story.length}/1200</p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-ink-950">Default category cover</p>
              <div className="grid grid-cols-4 gap-2">
                {COVER_OPTIONS.map((opt) => {
                  const asset = RIVEFLOW_IMAGES[opt.key];
                  const selected = category === opt.category;
                  return (
                    <button
                      key={opt.category}
                      type="button"
                      onClick={() => setCategory(opt.category)}
                      className={cn(
                        'overflow-hidden rounded-xl border p-1 text-center cursor-pointer',
                        selected ? 'border-river-700 ring-2 ring-river-500/30' : 'border-line',
                      )}
                    >
                      <Image
                        src={asset.src}
                        alt={opt.label}
                        width={160}
                        height={90}
                        className="aspect-video w-full rounded-lg object-cover"
                      />
                      <span className="mt-1 block truncate text-[11px] font-medium text-ink-600">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: MONEY, FLEXIBLE DEADLINE & HYBRID ROSTER */}
        {step === 3 && (
          <div className="space-y-5">
            {flowType === 'POOL' && (
              <Switch
                label="Set a target goal amount"
                description="Leave on to show progress toward your goal. Turn off for an open-ended pot."
                checked={hasTarget}
                onCheckedChange={setHasTarget}
              />
            )}

            {(hasTarget || flowType === 'SPLIT') && (
              <AmountInput
                label={`Amount you want to raise (${currency})`}
                valueMinor={targetMinor}
                onChangeMinor={setTargetMinor}
                currency={currency}
                onCurrencyChange={(next) => {
                  setCurrency(next);
                  if (!acceptedCurrencies.includes(next)) {
                    setAcceptedCurrencies([next, ...acceptedCurrencies]);
                  }
                }}
                availableCurrencies={['NGN', 'USD', 'GHS', 'KES']}
                quickAmountsMinor={[10_000_000, 25_000_000, 50_000_000]}
              />
            )}

            <div className="space-y-2 rounded-2xl border border-line bg-surface p-4">
              <p className="text-sm font-semibold text-ink-950">
                Accepted contributor currencies (Kora DCC)
              </p>
              <p className="text-xs text-ink-600">
                Relatives abroad can pay in these currencies and settle into your {currency} Flow.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {(['NGN', 'USD', 'GHS', 'KES', 'GBP', 'EUR'] as SupportedCurrency[]).map((c) => {
                  const active = acceptedCurrencies.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        if (c === currency) return;
                        setAcceptedCurrencies((prev) =>
                          prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c],
                        );
                      }}
                      className={cn(
                        'min-h-10 rounded-full border px-3.5 text-xs font-semibold cursor-pointer',
                        active
                          ? 'border-river-700 bg-river-100 text-river-700'
                          : 'border-line bg-surface-2 text-ink-600',
                      )}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
              <SelectField
                label="Flexible deadline rule"
                value={deadlinePolicy}
                onChange={(e) =>
                  setDeadlinePolicy(e.target.value as FlowDto['deadlinePolicy'])
                }
              >
                <option value="NONE">Ongoing (no deadline)</option>
                <option value="SOFT_REMINDER">Soft target date (stays open if overdue)</option>
                <option value="HARD_STOP">Hard stop (pauses contributions on date)</option>
              </SelectField>

              {deadlinePolicy !== 'NONE' && (
                <Field
                  label="Target date"
                  type="date"
                  value={deadlineDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                />
              )}

              <SelectField
                label="When target is reached"
                value={overTargetPolicy}
                onChange={(e) =>
                  setOverTargetPolicy(e.target.value as FlowDto['overTargetPolicy'])
                }
              >
                <option value="KEEP_OPEN">Keep accepting contributions</option>
                <option value="STOP_AT_TARGET">Stop automatically at target</option>
                <option value="STRETCH_GOAL">Continue as stretch goal</option>
              </SelectField>

              <Switch
                label="Contributors cover processing fees"
                description="Recommended so the Flow receives 100% of every contribution."
                checked={feePayer === 'CONTRIBUTOR'}
                onCheckedChange={(checked) =>
                  setFeePayer(checked ? 'CONTRIBUTOR' : 'ORGANISER')
                }
              />
            </div>

            <div
              className={cn(
                'flex items-center justify-between gap-3 rounded-2xl border p-4',
                flowType === 'SPLIT' && members.length === 0
                  ? 'border-sun/55 bg-sun/12'
                  : 'border-line bg-surface',
              )}
            >
              <div>
                <p className="text-sm font-semibold text-ink-950">
                  {flowType === 'SPLIT'
                    ? 'Split member roster (required)'
                    : 'Expected contributors list (optional)'}
                </p>
                <p className="text-xs text-ink-600">
                  {flowType === 'SPLIT' && members.length === 0
                    ? 'Add at least 1 member to your Split roster before continuing.'
                    : `${members.length} ${members.length === 1 ? 'person' : 'people'} added`}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setRosterOpen(true)}>
                <Users className="h-4 w-4" />
                {members.length > 0 ? 'Edit list' : 'Add people'}
              </Button>
            </div>
          </div>
        )}

        {/* STEP 4: PRIVACY */}
        {step === 4 && (
          <div className="space-y-5">
            {category === 'MEDICAL' && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-river-500/30 bg-river-100/60 p-4 text-xs text-ink-950">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-river-700" />
                <p>
                  <strong>Medical privacy lock active:</strong> Contributors can always remain
                  anonymous, and proof documents default to contributors/reviewers only.
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              {(
                [
                  {
                    value: 'FULL' as const,
                    title: 'Open',
                    desc: 'Names and amounts shown publicly unless a contributor hides theirs.',
                  },
                  {
                    value: 'NAMES_ONLY' as const,
                    title: 'Names only',
                    desc: 'Contributor names appear publicly without individual amounts.',
                  },
                  {
                    value: 'TOTALS_ONLY' as const,
                    title: 'Private (Totals only)',
                    desc: 'Public page shows total raised and count only.',
                  },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setLedgerVisibility(preset.value)}
                  className={cn(
                    'w-full rounded-2xl border p-4 text-left transition-colors cursor-pointer',
                    ledgerVisibility === preset.value
                      ? 'border-river-700 bg-river-100/70'
                      : 'border-line bg-surface hover:bg-surface-2',
                  )}
                >
                  <p className="text-sm font-semibold text-ink-950">{preset.title}</p>
                  <p className="mt-1 text-xs text-ink-600">{preset.desc}</p>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAdvancedPrivacyOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-river-700 cursor-pointer"
            >
              Advanced privacy switches
              <ChevronDown className={cn('h-4 w-4', advancedPrivacyOpen && 'rotate-180')} />
            </button>

            {advancedPrivacyOpen && (
              <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
                <Switch
                  label="Show contributor messages"
                  checked={showMessages}
                  onCheckedChange={setShowMessages}
                />
                {flowType === 'SPLIT' && (
                  <Switch
                    label="Show who has cleared publicly"
                    description="Off by default for rent/school privacy."
                    checked={showRoster}
                    onCheckedChange={setShowRoster}
                  />
                )}
                <Field
                  label="Optional 6-character Flow passcode"
                  maxLength={12}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Leave blank for open link access"
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 5: PAYEE & CO-SIGNER */}
        {step === 5 && (
          <div className="space-y-5">
            {payee && (
              <PayeeCard
                resolvedName={payee.resolvedName}
                bankName={payee.bankName ?? payee.bankCode}
                accountMasked={payee.accountMasked}
              />
            )}

            <div className="space-y-4 rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink-950">Verify payout account</p>
                <StatusPill tone="river" label="Live Kora check" />
              </div>

              <SelectField
                label="Payout country & rail"
                value={payoutDestId}
                onChange={(e) => {
                  setPayoutDestId(e.target.value as PayoutDestinationId);
                  setBankCode('');
                }}
              >
                {PAYOUT_DESTINATIONS.map((dest) => (
                  <option key={dest.id} value={dest.id}>
                    {dest.label}
                  </option>
                ))}
              </SelectField>

              <InstitutionCombobox
                label={
                  selectedDestination.rail === 'MOBILE_MONEY'
                    ? 'Mobile money operator'
                    : 'Bank or Microfinance Bank (MFB)'
                }
                items={institutions}
                value={bankCode}
                onChange={setBankCode}
                loading={institutionsLoading}
                error={institutionsError}
                onRetry={() => setInstitutionsReloadKey((k) => k + 1)}
                isMobileMoney={selectedDestination.rail === 'MOBILE_MONEY'}
              />

              <Field
                label={
                  selectedDestination.rail === 'MOBILE_MONEY'
                    ? 'Mobile money phone number'
                    : '10-digit account number'
                }
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={
                  selectedDestination.rail === 'MOBILE_MONEY' ? '0241234567' : '0123456789'
                }
              />

              <Button
                variant="secondary"
                className="w-full"
                loading={resolvingPayee}
                disabled={!bankCode || accountNumber.trim().length < 6}
                onClick={() => void handleResolvePayee()}
              >
                Verify account name with Kora
              </Button>
            </div>

            <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
              <Field
                label="Invite a co-signer (optional second payout approver)"
                type="email"
                value={cosignerEmail}
                onChange={(e) => setCosignerEmail(e.target.value)}
                placeholder="amaka@example.com"
              />
              <Button
                variant="ghost"
                size="sm"
                disabled={!cosignerEmail.includes('@')}
                onClick={() => void handleInviteCosigner()}
              >
                Send co-signer invite
              </Button>

              <FileDropzone
                label="Supporting proof / invoice (optional)"
                selectedFileName={proofFileName}
                onFileSelected={(file) => {
                  setProofFileName(file.name);
                  showToast('Proof attached for Phase 3/6 viewer');
                }}
              />
            </div>
          </div>
        )}

        {/* STEP 6: REVIEW & PUBLISH */}
        {step === 6 && flow && (
          <FlowPreviewPhone
            flow={{
              ...flow,
              title: title.trim() || 'Untitled Flow',
              story,
              category,
              type: flowType,
              currency,
              acceptedPaymentCurrencies: acceptedCurrencies,
              targetKobo: hasTarget ? targetMinor : null,
              ledgerVisibility,
              showMessages,
              showRoster,
            }}
            payee={payee}
            organiserName={profile?.displayName ?? 'You'}
            memberCount={members.length}
          />
        )}
      </StepWizardShell>

      {/* "Not sure?" Type Helper Sheet */}
      <ResponsiveSheet
        open={notSureOpen}
        onOpenChange={setNotSureOpen}
        title="Which Flow fits best?"
        footer={
          <Button
            className="w-full"
            onClick={() => {
              setFlowType(helperQ1 && helperQ2 ? 'SPLIT' : 'POOL');
              setNotSureOpen(false);
            }}
          >
            Use recommended ({helperQ1 && helperQ2 ? 'Split' : 'Pool'})
          </Button>
        }
      >
        <div className="space-y-4">
          <Switch
            label="Do you already know every person who will pay?"
            checked={helperQ1}
            onCheckedChange={setHelperQ1}
          />
          <Switch
            label="Does each person owe a fixed or assigned share?"
            checked={helperQ2}
            onCheckedChange={setHelperQ2}
          />
          <div className="rounded-xl bg-river-100/70 p-3.5 text-xs text-ink-950">
            <p className="flex items-center gap-1.5 font-semibold text-river-700">
              <Sparkles className="h-4 w-4" />
              Recommendation: {helperQ1 && helperQ2 ? 'Split' : 'Pool'}
            </p>
            <p className="mt-1 text-ink-600">
              {helperQ1 && helperQ2
                ? 'Split tracks individual shares, partial payments, and clearance certificates.'
                : 'Pool works best when amounts vary or people share the link freely.'}
            </p>
          </div>
        </div>
      </ResponsiveSheet>

      {flow && idToken && (
        <RosterSheet
          open={rosterOpen}
          onOpenChange={setRosterOpen}
          flowId={flow.id}
          idToken={idToken}
          currency={currency}
          isSplit={flowType === 'SPLIT'}
          members={members}
          onMembersChanged={setMembers}
        />
      )}

      <ResponsiveSheet
        open={publishConfirmOpen}
        onOpenChange={setPublishConfirmOpen}
        title="Ready to publish?"
        description="Review our transparency promise before going live."
        footer={
          <Button className="w-full" loading={publishing} onClick={() => void handlePublish()}>
            Publish Flow now
          </Button>
        }
      >
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-ink-600">
            You can edit the story anytime. Changes to target amount, deadline, or privacy after the
            first payment are automatically noted publicly in Updates so contributors stay informed.
          </p>
          {publishError && (
            <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
              {publishError}
            </p>
          )}
        </div>
      </ResponsiveSheet>
    </>
  );
}

export default function NewFlowPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <CreateWizardContent />
    </Suspense>
  );
}
