"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Award, CheckCircle2, Lock, ShieldCheck, Upload } from "lucide-react";
import { AppShell, Button, Field, Loading, Notice, SelectField } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { components } from "@/lib/api/schema";

type VerificationStatus = components["schemas"]["VerificationStatusDto"];
type SignedUpload = components["schemas"]["SignedUploadResponseDto"];

const TIERS = [
  {
    tier: "TIER_0",
    title: "Tier 0 · Unverified account",
    cap: "Collect up to cap; payouts locked",
    detail: "Verify your payout bank or mobile money account inside a fund to unlock Tier 1.",
  },
  {
    tier: "TIER_1",
    title: "Tier 1 · Bank or MoMo verified",
    cap: "Up to ₦2,000,000 per payout",
    detail: "Unlocked automatically once your first fund resolves a verified destination account.",
  },
  {
    tier: "TIER_2",
    title: "Tier 2 · Government or institutional ID",
    cap: "Unlimited payouts + priority review",
    detail: "Submit a valid Nigerian NIN, Passport, Driver's Licence, or CAC certificate below.",
  },
] as const;

export default function TrustVerificationPage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [status, setStatus] = useState<VerificationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [docType, setDocType] = useState<"NIN" | "PASSPORT" | "DRIVERS_LICENSE" | "CAC">("NIN");
  const [orgName, setOrgName] = useState("");
  const [idLast4, setIdLast4] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const loadStatus = useCallback(async () => {
    setError("");
    try {
      const data = await api.get<VerificationStatus>("/users/me/verification");
      setStatus(data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load verification status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ready && !user) router.replace("/auth?returnTo=/app/verify");
    if (ready && user) void loadStatus();
  }, [ready, user, router, loadStatus]);

  async function submitTier2(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Select a clear ID or CAC document image or PDF first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const signed = await api.post<SignedUpload>("/users/me/kyc/sign-upload", {
        mimeType: file.type || "image/jpeg",
      });

      const form = new FormData();
      form.append("file", file);
      form.append("api_key", signed.apiKey);
      form.append("timestamp", String(signed.timestamp));
      form.append("signature", signed.signature);
      form.append("folder", signed.folder);
      form.append("type", signed.deliveryType);

      const upRes = await fetch(
        `https://api.cloudinary.com/v1_1/${signed.cloudName}/auto/upload`,
        { method: "POST", body: form },
      );
      if (!upRes.ok) {
        throw new Error("Could not upload document to encrypted storage.");
      }
      const uploaded = (await upRes.json()) as { public_id: string };

      await api.post("/users/me/kyc", {
        documentType: docType,
        cloudinaryId: uploaded.public_id,
        organisationName: orgName.trim() || undefined,
        idLast4: idLast4.trim() || undefined,
      });

      setFile(null);
      setNotice("Tier 2 documents submitted for review.");
      await loadStatus();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not submit verification documents.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready || !user) return null;
  if (loading) return <AppShell backHref="/app" title="Trust & verification"><Loading label="Loading verification status" /></AppShell>;

  return (
    <AppShell backHref="/app" title="Trust & verification">
      <div className="page-stack">
        {error && <Notice tone="error">{error}</Notice>}
        {notice && <Notice tone="success">{notice}</Notice>}

        {status && (
          <>
            <div className="card card-pad">
              <div className="card-title">
                <div>
                  <span className="page-kicker">Organiser trust level</span>
                  <h2 style={{ margin: "6px 0 0", fontSize: 22 }}>
                    {status.kycTier.replace("TIER_", "Tier ")}
                  </h2>
                </div>
                <span className="badge-pill success">
                  <ShieldCheck size={14} /> Active tier
                </span>
              </div>
              <p className="text-muted text-small" style={{ margin: "0 0 20px" }}>
                Higher trust tiers unlock larger payout releases without friction while protecting contributors.
              </p>

              <div className="tier-grid">
                {TIERS.map((item) => {
                  const unlocked =
                    status.kycTier === "TIER_2" ||
                    (status.kycTier === "TIER_1" && item.tier !== "TIER_2") ||
                    item.tier === "TIER_0";
                  const current = status.kycTier === item.tier;
                  return (
                    <div key={item.tier} className={`tier-card ${current ? "active" : ""}`}>
                      <div className="tier-card-head">
                        <span className="tier-card-title">
                          {unlocked ? <CheckCircle2 size={18} /> : <Lock size={18} />}
                          <strong>{item.title}</strong>
                        </span>
                        <span className={`badge-pill ${current ? "success" : ""}`}>
                          {current ? "Current" : unlocked ? "Unlocked" : "Locked"}
                        </span>
                      </div>
                      <div className="tier-card-cap">{item.cap}</div>
                      <p className="tier-card-desc">{item.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {status.kycTier !== "TIER_2" && (
              <section className="card card-pad">
                <div className="card-title">
                  <span className="icon-text">
                    <Award size={18} />
                    <h2>Apply for Tier 2 (Unlimited payouts)</h2>
                  </span>
                  {status.latestSubmissionStatus === "KYC_TIER2_SUBMITTED" && (
                    <span className="badge-pill">Under review</span>
                  )}
                </div>

                <form className="form-stack" noValidate onSubmit={(e) => void submitTier2(e)}>
                  <div className="content-grid two">
                    <SelectField
                      label="Document type"
                      name="docType"
                      value={docType}
                      onChange={(value) => setDocType(value as typeof docType)}
                      options={[
                        { value: "NIN", label: "Nigerian NIN Slip / Card" },
                        { value: "PASSPORT", label: "International Passport" },
                        { value: "DRIVERS_LICENSE", label: "Driver's Licence" },
                        { value: "CAC", label: "CAC Certificate / School Registration" },
                      ]}
                    />
                    <Field
                      label="Last 4 digits (optional)"
                      name="idLast4"
                      placeholder="7890"
                      value={idLast4}
                      onChange={setIdLast4}
                    />
                  </div>

                  <Field
                    label="Organisation / School / Hospital name (optional)"
                    name="orgName"
                    placeholder="e.g. LUTH Support Committee"
                    value={orgName}
                    onChange={setOrgName}
                  />

                  <div className="field">
                    <span className="field-label">Upload document (JPG, PNG, WebP, or PDF up to 10 MB)</span>
                    <label className="upload-zone">
                      <Upload size={18} />
                      <strong>{file ? file.name : "Choose ID or CAC file from your device"}</strong>
                      <span>Stored encrypted and never displayed publicly.</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        style={{ display: "none" }}
                        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>

                  <div>
                    <Button type="submit" disabled={!file || busy}>
                      <ShieldCheck size={16} />
                      {busy ? "Submitting..." : "Submit for Tier 2 review"}
                    </Button>
                  </div>
                </form>
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
