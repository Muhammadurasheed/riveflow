"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { AppShell, Button, Loading, Notice } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { components } from "@/lib/api/schema";

type ShareKit = components["schemas"]["ShareKitDto"];

export default function FundSharePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [kit, setKit] = useState<ShareKit | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace("/auth");
    if (user) api.get<ShareKit>(`/flows/${id}/share-kit`)
      .then(setKit)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "The share kit could not be loaded."));
  }, [ready, user, router, id]);

  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(true); window.setTimeout(() => setCopied(false), 2200); }
    catch { setError("Could not copy. Select the link and copy it instead."); }
  }

  if (!ready || !user) return null;
  return <AppShell title="Share your group fund" backHref={`/app/f/${id}`}>
    {error && <div style={{ marginBottom: 15 }}><Notice tone="error">{error}</Notice></div>}
    {!kit ? <div className="card"><Loading label="Preparing your share details" /></div> : <div className="content-grid two">
      <section className="card card-pad"><div className="card-title"><h2><span className="icon-text"><Share2 size={17} /> One link for your group</span></h2></div><p className="card-subtitle">People can read about the fund, contribute, and check receipts from this page.</p>
        <div className="fee-live"><strong style={{ display: "block", overflowWrap: "anywhere", fontSize: 12 }}>{kit.publicUrl}</strong><div style={{ marginTop: 13 }}><Button onClick={() => void copy(kit.publicUrl)}><Copy size={14} /> {copied ? "Copied" : "Copy fund link"}</Button></div></div>
        <div className="share-actions" style={{ marginTop: 15 }}><Button href={kit.whatsappLink} variant="outline"><Share2 size={14} /> Send on WhatsApp</Button><Button href={kit.flyerLink} variant="outline">Open flyer</Button></div>
        <img className="share-qr" src={kit.qrLink} alt={`QR code for ${kit.title}`} /><p className="text-muted text-small" style={{ textAlign: "center" }}>Your group can scan this to open the fund.</p>
      </section>
      <section className="card card-pad"><div className="card-title"><h2>Message ideas</h2></div><p className="card-subtitle">Use a suggested caption or write it in your own words.</p>{kit.captions.map((caption) => <article className="card" key={caption.label} style={{ padding: 17, marginBottom: 10, boxShadow: "none" }}><div className="card-title" style={{ marginBottom: 7 }}><h3 style={{ fontSize: 13 }}>{caption.label}</h3><Button variant="quiet" onClick={() => void copy(caption.text)}><Copy size={13} /> Copy</Button></div><p className="text-muted text-small" style={{ margin: 0 }}>{caption.text}</p></article>)}</section>
    </div>}
    <div className="form-actions"><Button href={`/app/f/${id}`} variant="quiet">Back to fund</Button><span className="text-muted text-small">The share link opens the public fund page.</span></div>
  </AppShell>;
}
