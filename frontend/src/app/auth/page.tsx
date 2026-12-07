'use client';

import { ArrowLeft, ArrowRight, CheckCircle2, Lock, QrCode, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { RiveWordmark } from '@/components/riveflow/rive-brand';
import { Button } from '@/components/ui/button';
import { Field, PasswordField } from '@/components/ui/field';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StatusPill } from '@/components/ui/status-pill';
import {
  isFirebaseConfigured,
  mapFirebaseErrorToPlainEnglish,
  sendResetEmail,
  signInEmailPassword,
  signInWithGoogleWithFallback,
  signUpEmailPassword,
} from '@/lib/firebase/client';

function AuthFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get('returnTo');
  const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';
  const { firebaseUser, loading: authLoading, refreshProfile } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const firebaseReady = isFirebaseConfigured();

  useEffect(() => {
    if (!authLoading && firebaseUser) {
      router.replace(returnTo || '/app');
    }
  }, [authLoading, firebaseUser, returnTo, router]);

  const handleGoogle = async () => {
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const cred = await signInWithGoogleWithFallback();
      if (!cred) {
        return;
      }
      await refreshProfile();
      const createdAt = cred.user.metadata.creationTime;
      const lastSignIn = cred.user.metadata.lastSignInTime;
      const isNewUser = Boolean(createdAt && lastSignIn && createdAt === lastSignIn);
      router.replace(returnTo || (isNewUser ? '/welcome' : '/app'));
    } catch (err) {
      setError(mapFirebaseErrorToPlainEnglish(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);

    try {
      if (mode === 'reset') {
        await sendResetEmail(email.trim());
        setInfoMessage('Password reset email sent. Check your inbox and spam folder.');
        setMode('signin');
        return;
      }

      if (mode === 'signup') {
        if (displayName.trim().length < 2) {
          setError('Enter your full name or organisation name so contributors can verify who launched the Flow.');
          return;
        }
        await signUpEmailPassword(email.trim(), password, displayName);
        await refreshProfile();
        router.replace(returnTo || '/welcome');
        return;
      }

      await signInEmailPassword(email.trim(), password);
      await refreshProfile();
      router.replace(returnTo || '/app');
    } catch (err) {
      setError(mapFirebaseErrorToPlainEnglish(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper text-ink-950 flex flex-col">
      {/* Clean top bar */}
      <header className="border-b border-line/70 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-4 sm:px-8">
          <RiveWordmark href="/" />
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-600 transition-colors hover:bg-surface-2 hover:text-ink-950"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Back to home</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1120px] flex-1 items-center px-4 py-8 sm:px-8 lg:py-12">
        <div className="grid w-full items-center gap-10 lg:grid-cols-12">
          {/* Left Architectural Value Column */}
          <div className="hidden lg:col-span-5 lg:block">
            <div className="rounded-[28px] bg-[#0B1A1F] p-8 text-[#F2F6F7] shadow-[var(--shadow-3)]">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#4CC3C8]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Powered by Kora rails
              </span>

              <h2 className="mt-5 font-display text-3xl leading-tight font-bold tracking-[-0.025em] text-white">
                Collective accounts built for financial accountability.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#A9BDC3]">
                Launch dedicated contribution links in minutes. Payees are bank-verified before collection opens, and every incoming naira writes to an immutable public ledger.
              </p>

              <ul className="mt-8 space-y-4 border-t border-white/10 pt-6 text-sm">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3DBE8B]" />
                  <span>
                    <strong className="font-semibold text-white">Zero contributor onboarding.</strong>{' '}
                    Group members pay directly via transfer, card, or mobile money.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#4CC3C8]" />
                  <span>
                    <strong className="font-semibold text-white">Upfront account verification.</strong>{' '}
                    Kora NUBAN and mobile money resolution locks destination details before first payment.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[#4CC3C8]" />
                  <span>
                    <strong className="font-semibold text-white">Verifiable proof at every step.</strong>{' '}
                    Every payment issues a signed receipt QR and itemized payout record.
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* Right Auth Form Column */}
          <div className="mx-auto w-full max-w-[440px] lg:col-span-7">
            <div className="rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-2)] sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <StatusPill tone="river" label="Organiser workspace" />
              </div>

              <h1 className="mt-4 font-display text-2xl font-bold tracking-[-0.02em] text-ink-950 sm:text-3xl">
                {mode === 'signup'
                  ? 'Create an organiser account'
                  : mode === 'reset'
                    ? 'Reset your password'
                    : 'Sign in to RiveFlow'}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
                {mode === 'reset'
                  ? 'Enter your account email and we will send password recovery instructions.'
                  : 'Organisers manage Flows, payouts, and receipts here. Contributors never need an account.'}
              </p>

              {mode !== 'reset' && (
                <div className="mt-5">
                  <SegmentedControl
                    ariaLabel="Select authentication mode"
                    value={mode}
                    onChange={(next) => {
                      setError(null);
                      setInfoMessage(null);
                      setMode(next);
                    }}
                    className="grid w-full grid-cols-2"
                    options={[
                      { value: 'signin', label: 'Sign in' },
                      { value: 'signup', label: 'Create account' },
                    ]}
                  />
                </div>
              )}

              {!firebaseReady && (
                <div className="mt-4 rounded-xl border border-sun/40 bg-sun/12 p-3 text-xs text-ink-950">
                  Firebase web credentials (`NEXT_PUBLIC_FIREBASE_*`) are not configured in this environment.
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-medium text-danger"
                >
                  {error}
                </div>
              )}

              {infoMessage && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-success/30 bg-success/10 p-3 text-xs font-medium text-success"
                >
                  {infoMessage}
                </div>
              )}

              {mode !== 'reset' && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    className="mt-5 w-full"
                    loading={submitting}
                    disabled={!firebaseReady}
                    onClick={() => void handleGoogle()}
                  >
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.14H1.05v3.14C3.09 21.2 7.22 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.03 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.05C.38 7.59 0 9.1 0 10.7s.38 3.11 1.05 4.45l3.98-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.22 0 3.09 2.8 1.05 6.85l3.98 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                  </Button>

                  <div className="my-5 flex items-center gap-3 text-xs font-medium text-ink-400">
                    <span className="h-px flex-1 bg-line" />
                    <span>or continue with email</span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                </>
              )}

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
                {mode === 'signup' && (
                  <Field
                    label="Full name or organisation"
                    placeholder="e.g. Rasheed Yekini"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                )}

                <Field
                  label="Work or personal email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@organisation.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />

                {mode !== 'reset' && (
                  <PasswordField
                    label="Password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    placeholder="Enter your password"
                    hint={mode === 'signup' ? 'Minimum 8 characters.' : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                )}

                <Button
                  type="submit"
                  className="mt-1 w-full"
                  loading={submitting}
                  disabled={!firebaseReady}
                >
                  <span>
                    {mode === 'signup'
                      ? 'Create account'
                      : mode === 'reset'
                        ? 'Send reset link'
                        : 'Sign in'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Button>
              </form>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-line pt-4 text-xs text-ink-600">
                {mode === 'reset' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setMode('signin');
                    }}
                    className="cursor-pointer font-semibold text-river-700 hover:underline"
                  >
                    Return to sign in
                  </button>
                ) : (
                  <>
                    <span className="text-ink-400">Protected by Firebase Auth</span>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMode('reset');
                      }}
                      className="cursor-pointer font-medium text-ink-600 hover:text-ink-950 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <AuthFormContent />
    </Suspense>
  );
}
