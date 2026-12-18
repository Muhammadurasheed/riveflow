"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, AtSign, Chrome, Eye, EyeOff, KeyRound, LockKeyhole } from "lucide-react";
import { Brand, Button, Field, Notice, SiteHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import Link from "next/link";

export default function AuthPage() {
  const router = useRouter();
  const { user, ready, configured, signIn, signInGoogle } = useAuth();
  const [create, setCreate] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace("/welcome");
  }, [ready, user, router]);

  async function emailSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(email, password, create);
      router.push("/welcome");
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
      router.push("/welcome");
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
              <Button variant="outline" disabled={!configured || busy} onClick={() => void googleSubmit()}><Chrome size={16} /> Continue with Google</Button>
              <div className="form-divider">or use email</div>
              <form className="form-stack" onSubmit={(event) => void emailSubmit(event)}>
                <Field
                  label="Email address"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  icon={<AtSign size={15} />}
                  required
                  value={email}
                  onChange={setEmail}
                />
                <Field
                  label="Password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={create ? "new-password" : "current-password"}
                  placeholder="At least 8 characters"
                  icon={<KeyRound size={15} />}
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
                  onChange={setPassword}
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
          <aside className="auth-aside" style={{ position: "relative" }}>
            <div className="tangerine-orb" style={{ top: "74%", left: "78%", opacity: 0.88 }} aria-hidden="true" />
            <Brand />
            <div style={{ position: "relative", zIndex: 1 }}><blockquote>“The group should be able to see what happened, without asking you to explain it twice.”</blockquote><p>Clear payment records, made for people who know each other.</p></div>
            <span className="auth-aside-note" style={{ position: "relative", zIndex: 1 }}>Your sign-in is handled by Firebase.</span>
          </aside>
        </div>
      </main>
    </>
  );
}
