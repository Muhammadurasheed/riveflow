'use client';

import { ArrowRight, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { PublicLayout } from '@/components/layouts/public-layout';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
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
  const { firebaseUser, loading: authLoading, refreshProfile } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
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
        // Redirect flow started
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
          setError('Enter your name so contributors know who is organising.');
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
    <PublicLayout
      rightSlot={
        <Link
          href="/"
          className="inline-flex min-h-12 items-center px-3 text-sm font-medium text-ink-600 hover:text-ink-950"
        >
          Back
        </Link>
      }
    >
      <div className="mx-auto max-w-md py-4 sm:py-8">
        <div className="rounded-[24px] border border-line bg-surface p-6 shadow-[var(--shadow-2)] sm:p-8">
          <StatusPill tone="river" label="Organiser access" />
          <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink-950">
            {mode === 'signup'
              ? 'Create your RiveFlow account'
              : mode === 'reset'
                ? 'Reset your password'
                : 'Sign in to RiveFlow'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-600">
            {mode === 'reset'
              ? 'We will email you a secure link to pick a new password.'
              : 'Contributors never need an account to pay—only organisers sign in.'}
          </p>

          {!firebaseReady && (
            <div className="mt-4 rounded-xl border border-sun/40 bg-sun/12 p-3 text-xs text-ink-950">
              Firebase web credentials (`NEXT_PUBLIC_FIREBASE_*`) are missing in `.env.local`.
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
                className="mt-6 w-full"
                loading={submitting}
                disabled={!firebaseReady}
                onClick={() => void handleGoogle()}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
                Continue with Google
              </Button>

              <div className="my-5 flex items-center gap-3 text-xs text-ink-400">
                <span className="h-px flex-1 bg-line" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-line" />
              </div>
            </>
          )}

          <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
            {mode === 'signup' && (
              <Field
                label="Your full name"
                placeholder="Rasheed Yekini"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            )}

            <Field
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="rasheed@riveflow.live"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            {mode !== 'reset' && (
              <Field
                label="Password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            )}

            <Button
              type="submit"
              className="w-full"
              loading={submitting}
              disabled={!firebaseReady}
            >
              <Mail className="h-4 w-4" />
              {mode === 'signup'
                ? 'Create account'
                : mode === 'reset'
                  ? 'Send reset link'
                  : 'Sign in'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600">
            {mode === 'signin' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('signup');
                  }}
                  className="font-semibold text-river-700 hover:underline cursor-pointer"
                >
                  New to RiveFlow? Create account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('reset');
                  }}
                  className="hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('signin');
                }}
                className="font-semibold text-river-700 hover:underline cursor-pointer"
              >
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <AuthFormContent />
    </Suspense>
  );
}
