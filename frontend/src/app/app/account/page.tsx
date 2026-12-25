"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Save, ShieldCheck, UserRound } from "lucide-react";
import { AppShell, Button, Field, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { components } from "@/lib/api/schema";

type Profile = components["schemas"]["UserProfileDto"];

export default function AccountPage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (ready && !user) router.replace("/auth");
    if (!user) return;
    api.get<Profile>("/users/me").then(setProfile)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Account details could not be loaded."))
      .finally(() => setLoading(false));
  }, [ready, user, router]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const values = new FormData(event.currentTarget);
    try {
      const updated = await api.patch<Profile>("/users/me", {
        displayName: String(values.get("displayName") || "").trim(),
        phone: String(values.get("phone") || "").trim(),
      });
      setProfile(updated); setNotice("Your account details are saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Account details could not be saved."); }
    finally { setBusy(false); }
  }

  async function savePin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const values = new FormData(event.currentTarget);
    const pin = String(values.get("pin") || "");
    const confirmPin = String(values.get("confirmPin") || "");
    if (pin.length < 4 || pin.length > 8) { setError("Choose a payout PIN with 4 to 8 digits."); setBusy(false); return; }
    if (pin !== confirmPin) { setError("The PINs do not match."); setBusy(false); return; }
    try {
      await api.post("/users/me/payout-pin", { pin, confirmPin, currentPin: String(values.get("currentPin") || "") || undefined });
      setNotice("Your payout PIN is ready.");
      event.currentTarget.reset();
      const refreshed = await api.get<Profile>("/users/me");
      setProfile(refreshed);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Payout PIN could not be saved."); }
    finally { setBusy(false); }
  }

  if (!ready || !user) return null;
  if (loading) return <AppShell><Loading label="Loading your account" /></AppShell>;
  return <AppShell>
    <div className="page-intro"><div><h1>Keep your details up to date.</h1><p>Your details are used for fund updates and secure payouts.</p></div></div>
    {error && <div style={{ marginBottom: 15 }}><Notice tone="error">{error}</Notice></div>}
    {notice && <div style={{ marginBottom: 15 }}><Notice tone="success">{notice}</Notice></div>}
    <div className="content-grid two">
      <section className="card card-pad"><div className="card-title"><h2><span className="icon-text"><UserRound size={17} /> Profile</span></h2></div>
        <form className="form-stack" noValidate onSubmit={(event) => void saveProfile(event)}><Field label="Display name" name="displayName" required value={profile?.displayName || ""} onChange={(value) => setProfile((current) => current ? { ...current, displayName: value } : current)} /><Field label="Email address" name="email" type="email" disabled value={profile?.email || user.email || ""} hint="Email is managed by your sign-in provider." /><Field label="Phone number" name="phone" type="tel" value={profile?.phone || ""} onChange={(value) => setProfile((current) => current ? { ...current, phone: value } : current)} /><Button type="submit" disabled={busy}><Save size={14} /> Save details</Button></form>
      </section>
      <section className="card card-pad"><div className="card-title"><h2><span className="icon-text"><ShieldCheck size={17} /> Trust and payouts</span></h2></div>
        <div className="list-row"><span className="list-row-main"><strong>Verification level</strong><small>Higher levels may allow larger payouts</small></span><span className="list-row-end"><strong>{profile?.kycTier.replace("TIER_", "Tier ")}</strong></span></div>
        <div className="list-row"><span className="list-row-main"><strong>Payout PIN</strong><small>Required before money can be sent</small></span><span className="list-row-end"><strong>{profile?.hasPayoutPin ? "Set" : "Not set"}</strong></span></div>
        <div style={{ marginTop: 16 }}><Button href="/app/verify" variant="outline">Review verification</Button></div>
        <div className="divider" />
        <h3 style={{ margin: "0 0 15px", fontSize: 14 }}><span className="icon-text"><KeyRound size={16} /> {profile?.hasPayoutPin ? "Change payout PIN" : "Set a payout PIN"}</span></h3>
        <form className="form-stack" noValidate onSubmit={(event) => void savePin(event)}>{profile?.hasPayoutPin && <Field label="Current PIN" name="currentPin" type="password" required />}<Field label="New PIN" name="pin" type="password" required placeholder="4 to 8 digits" /><Field label="Confirm new PIN" name="confirmPin" type="password" required placeholder="Enter it again" /><Button type="submit" disabled={busy}>{profile?.hasPayoutPin ? "Update PIN" : "Set payout PIN"}</Button></form>
      </section>
    </div>
  </AppShell>;
}
