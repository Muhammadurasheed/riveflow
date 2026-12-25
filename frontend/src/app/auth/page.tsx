"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, AtSign, Eye, EyeOff, KeyRound, LockKeyhole } from "lucide-react";
import { Brand, Button, Field, Notice, SiteHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import Link from "next/link";

function safeReturnTo(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/app";
  return raw;
}

function AuthPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = safeReturnTo(searchParams.get("returnTo"));
  const { user, ready, configured, signIn, signInGoogle } = useAuth();
  const [create, setCreate] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace(returnTo);
  }, [ready, user, router, returnTo]);

  async function emailSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Enter a valid email address, like you@example.com.";
    }
    if (!password || password.length < 8) {
      nextErrors.password = "Use at least 8 characters for your password.";
    }
    if (nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    setBusy(true);
    try {
      await signIn(email.trim(), password, create);
      router.push(returnTo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We could not sign you in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function googleSubmit() {
    setError("");
    setBusy(true);
    try {
      await signInGoogle();
      router.push(returnTo);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Google sign-in did not finish. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="app-content auth-page-main">
        <div className="auth-wrap">
          <section
            className="card auth-card glass-panel"
            style={{ backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" }}
          >
            <Link href="/" className="auth-back"><ArrowLeft size={16} /> Back</Link>
            <h1>{create ? "Create your account" : "Log in"}</h1>
            <p>Sign in to manage your group funds and payment records.</p>
            {error && <div style={{ marginBottom: 16 }}><Notice tone="error">{error}</Notice></div>}
            {!configured && <div style={{ marginBottom: 16 }}><Notice><LockKeyhole size={15} /> Add the Firebase web settings to frontend/.env.local to enable sign-in.</Notice></div>}
            <div className="form-stack">
              <Button variant="outline" disabled={!configured || busy} onClick={() => void googleSubmit()}>
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                Continue with Google
              </Button>
              <div className="form-divider">or use email</div>
              <form className="form-stack" noValidate onSubmit={(event) => void emailSubmit(event)}>
                <Field
                  label="Email address"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  icon={<AtSign size={17} />}
                  required
                  value={email}
                  error={fieldErrors.email}
                  onChange={(value) => {
                    setEmail(value);
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                />
                <Field
                  label="Password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={create ? "new-password" : "current-password"}
                  placeholder="At least 8 characters"
                  icon={<KeyRound size={17} />}
                  trailing={
                    <button
                      type="button"
                      className="field-trailing-icon"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  }
                  minLength={8}
                  required
                  value={password}
                  error={fieldErrors.password}
                  onChange={(value) => {
                    setPassword(value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                />
                <Button type="submit" variant="dark" disabled={!configured || busy}>{busy ? "Please wait..." : create ? "Create account" : "Log in"}</Button>
              </form>
              <p className="text-muted text-small" style={{ textAlign: "center", margin: "6px 0 0" }}>
                {create ? "Already have an account?" : "New to riveflow?"}{" "}
                <button className="text-link" style={{ border: 0, background: "none", cursor: "pointer" }} onClick={() => { setCreate(!create); setError(""); }}>
                  {create ? "Log in" : "Create an account"}
                </button>
              </p>
            </div>
          </section>
          <aside className="auth-aside">
            <Brand />
            <div className="auth-aside-center">
              <blockquote>Experience better group collections and fund pooling.</blockquote>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={null}>
      <AuthPageInner />
    </Suspense>
  );
}
