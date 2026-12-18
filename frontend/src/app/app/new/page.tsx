"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleHelp, Eye, EyeOff, LockKeyhole, ReceiptText, Save, UsersRound } from "lucide-react";
import { AppShell, Button, Field, Notice, SelectField } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { toMinorUnits } from "@/lib/money";
import type { components } from "@/lib/api/schema";

type Flow = components["schemas"]["FlowResponseDto"];
type FlowType = NonNullable<components["schemas"]["CreateFlowDto"]["type"]>;
type Category = NonNullable<components["schemas"]["CreateFlowDto"]["category"]>;

const categories: Array<{ value: Category; label: string }> = [
  { value: "FAMILY", label: "Family" },
  { value: "MEDICAL", label: "Medical care" },
  { value: "SCHOOL", label: "School" },
  { value: "RENT_BILLS", label: "Rent and bills" },
  { value: "EVENT", label: "Event or trip" },
  { value: "COMMUNITY", label: "Community" },
  { value: "GROUP_PURCHASE", label: "Group purchase" },
  { value: "EMERGENCY", label: "Emergency" },
  { value: "OTHER", label: "Something else" },
];

type DraftForm = {
  type: FlowType;
  category: Category;
  title: string;
  story: string;
  coverImageUrl: string;
  galleryUrlsText: string;
  target: string;
  currency: string;
  deadline: string;
  feePayer: "CONTRIBUTOR" | "ORGANISER";
  ledgerVisibility: "FULL" | "NAMES_ONLY" | "AMOUNTS_ONLY" | "TOTALS_ONLY";
  showRoster: boolean;
  showMessages: boolean;
  passcode: string;
};

const defaultForm: DraftForm = {
  type: "POOL",
  category: "FAMILY",
  title: "",
  story: "",
  coverImageUrl: "",
  galleryUrlsText: "",
  target: "",
  currency: "NGN",
  deadline: "",
  feePayer: "CONTRIBUTOR",
  ledgerVisibility: "FULL",
  showRoster: true,
  showMessages: true,
  passcode: "",
};

const steps = ["About the fund", "Goal and timing", "Privacy and review"];

function flowPayload(form: DraftForm) {
  return {
    type: form.type,
    category: form.category,
    title: form.title.trim(),
    story: form.story.trim(),
    coverImageUrl: form.coverImageUrl.trim() || undefined,
    galleryUrls: form.galleryUrlsText.split(/[\n,]/).map((url) => url.trim()).filter(Boolean),
    currency: form.currency,
    acceptedPaymentCurrencies: [form.currency],
    targetKobo: form.target ? toMinorUnits(form.target) : undefined,
    deadlineAt: form.deadline ? new Date(`${form.deadline}T23:59:59`).toISOString() : undefined,
    deadlinePolicy: form.deadline ? "HARD_STOP" : "NONE",
    overTargetPolicy: "STOP_AT_TARGET",
    minContributionKobo: "100",
    suggestedAmounts: [],
    feePayer: form.feePayer,
    ledgerVisibility: form.ledgerVisibility,
    showRoster: form.showRoster,
    showMessages: form.showMessages,
    payeeKind: "INDIVIDUAL",
    passcode: form.passcode || undefined,
  };
}

export default function NewFundPage() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [form, setForm] = useState<DraftForm>(defaultForm);
  const [step, setStep] = useState(0);
  const [flowId, setFlowId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const formRef = useRef(form);
  const flowIdRef = useRef("");
  const autoSaveLock = useRef(false);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  formRef.current = form;

  useEffect(() => {
    if (ready && !user) router.replace("/auth");
    try {
      const saved = localStorage.getItem("riveflow-new-fund");
      const category = localStorage.getItem("riveflow-category") as Category | null;
      if (saved) setForm((current) => ({ ...current, ...JSON.parse(saved) as Partial<DraftForm> }));
      else if (category && categories.some((option) => option.value === category)) setForm((current) => ({ ...current, category }));
    } catch {
      localStorage.removeItem("riveflow-new-fund");
    }
  }, [ready, user, router]);

  useEffect(() => {
    if (form.title || form.story || form.target) localStorage.setItem("riveflow-new-fund", JSON.stringify(form));
  }, [form]);

  useEffect(() => {
    if (!user || !form.title.trim() || (form.target && !/^\d+(\.\d{0,2})?$/.test(form.target.trim()))) return;
    const save = async () => {
      if (autoSaveLock.current) {
        autoSaveTimer.current = setTimeout(() => void save(), 250);
        return;
      }
      autoSaveLock.current = true;
      const current = formRef.current;
      try {
        let currentId = flowIdRef.current;
        if (!currentId) {
          const created = await api.post<Flow>("/flows", {
            type: current.type,
            category: current.category,
            title: current.title.trim(),
          });
          currentId = created.id;
          flowIdRef.current = currentId;
          setFlowId(currentId);
        }
        await api.patch<Flow>(`/flows/${currentId}`, flowPayload(current));
        setError("");
        setNotice("Draft autosaved to your workspace.");
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "The draft could not be autosaved. Use Save draft to try again.");
      } finally {
        autoSaveLock.current = false;
      }
    };
    autoSaveTimer.current = setTimeout(() => void save(), 900);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [form, user]);

  function update<Key extends keyof DraftForm>(key: Key, value: DraftForm[Key]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function validateStep() {
    if (step === 0 && !form.title.trim()) return "Give your group fund a name before continuing.";
    if (step === 1 && form.target && !/^\d+(\.\d{0,2})?$/.test(form.target.trim())) return "Enter a goal using numbers, like 250 or 250.00.";
    if (step === 2 && form.passcode && form.passcode.length < 4) return "Use at least four characters for the passcode.";
    return "";
  }

  async function saveDraft(publish = false) {
    const validation = validateStep();
    if (validation) {
      setError(validation);
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    while (autoSaveLock.current) await new Promise((resolve) => setTimeout(resolve, 100));
    autoSaveLock.current = true;
    try {
      let flow: Flow;
      if (flowIdRef.current) {
        flow = await api.patch<Flow>(`/flows/${flowIdRef.current}`, flowPayload(form));
      } else {
        flow = await api.post<Flow>("/flows", {
          type: form.type,
          category: form.category,
          title: form.title.trim(),
        });
        flowIdRef.current = flow.id;
        setFlowId(flow.id);
        flow = await api.patch<Flow>(`/flows/${flow.id}`, flowPayload(form));
      }

      if (publish) {
        await api.post<Flow>(`/flows/${flow.id}/publish`);
        localStorage.removeItem("riveflow-new-fund");
        router.push(`/app/f/${flow.id}`);
        return;
      }
      setNotice("Draft saved. You can come back to finish it any time.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The fund could not be saved.");
    } finally {
      autoSaveLock.current = false;
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (step < steps.length - 1) {
      const validation = validateStep();
      if (validation) { setError(validation); return; }
      setError("");
      setStep((current) => current + 1);
      return;
    }
    void saveDraft(true);
  }

  if (!ready || !user) return null;

  return (
    <AppShell>
      <div className="page-intro"><div><h1>Make the purpose clear.</h1><p>Your progress is saved on this device. Save a draft to keep it in your workspace.</p></div></div>
      <div className="content-grid two">
        <section className="card card-pad">
          <div className="tab-row" aria-label="Fund setup steps">{steps.map((label, index) => <button key={label} type="button" className={`tab-button ${index === step ? "active" : ""}`} onClick={() => index < step && setStep(index)}>{index < step ? <Check size={13} /> : `${index + 1}.`} {label}</button>)}</div>
          <form className="form-stack" onSubmit={onSubmit}>
            {step === 0 && <>
              <div><span className="field-label">What are you starting?</span><div className="choice-options" style={{ marginTop: 8 }}><button type="button" className={`choice-option ${form.type === "POOL" ? "selected" : ""}`} onClick={() => update("type", "POOL")}><UsersRound size={17} /> Group fund</button><button type="button" className={`choice-option ${form.type === "SPLIT" ? "selected" : ""}`} onClick={() => update("type", "SPLIT")}><ReceiptText size={17} /> Split fund</button></div></div>
              <Field label="Fund name" name="title" placeholder="e.g. Help with Nana’s hospital visit" required value={form.title} onChange={(value) => update("title", value)} />
              <SelectField label="Category" name="category" value={form.category} onChange={(value) => update("category", value as Category)} options={categories} />
              <Field label="What should people know?" name="story" placeholder="Share a little context. You can add updates later." as="textarea" value={form.story} onChange={(value) => update("story", value)} hint="A few clear sentences help people understand what the group is supporting." />
              <Field label="Cover image link (optional)" name="coverImageUrl" type="url" placeholder="https://…" value={form.coverImageUrl} onChange={(value) => update("coverImageUrl", value)} hint="Use an image you host and have permission to share. It will appear on the public fund page." />
              <Field label="More image links (optional)" name="galleryUrls" as="textarea" placeholder="Add one hosted image link per line" value={form.galleryUrlsText} onChange={(value) => update("galleryUrlsText", value)} hint="These can be included as part of your fund story." rows={2} />
            </>}
            {step === 1 && <>
              <div className="card" style={{ padding: 18, background: "var(--paper-alt)", boxShadow: "none" }}><strong style={{ fontSize: 12 }}>{form.type === "SPLIT" ? "Set a shared goal" : "Set a goal, if you have one"}</strong><p className="text-muted text-small" style={{ margin: "5px 0 0" }}>{form.type === "SPLIT" ? "You can add each person’s share after creating the fund." : "People will see how the group is getting along."}</p></div>
              <Field label="Goal amount" name="target" type="number" placeholder="e.g. 2,500.00" value={form.target} onChange={(value) => update("target", value)} min="1" hint="Leave this blank if there is no fixed target." />
              <SelectField label="Fund currency" name="currency" value={form.currency} onChange={(value) => update("currency", value)} options={[{ value: "NGN", label: "Nigerian naira (NGN)" }, { value: "GHS", label: "Ghanaian cedi (GHS)" }, { value: "KES", label: "Kenyan shilling (KES)" }, { value: "USD", label: "US dollar (USD)" }]} />
              <Field label="Closing date" name="deadline" type="date" value={form.deadline} onChange={(value) => update("deadline", value)} min={new Date().toISOString().slice(0, 10)} hint="People will see when contributions stop." />
              <div><span className="field-label">Who covers payment fees?</span><div className="choice-options" style={{ marginTop: 8 }}><button type="button" className={`choice-option ${form.feePayer === "CONTRIBUTOR" ? "selected" : ""}`} onClick={() => update("feePayer", "CONTRIBUTOR")}>Contributors see fees at checkout</button><button type="button" className={`choice-option ${form.feePayer === "ORGANISER" ? "selected" : ""}`} onClick={() => update("feePayer", "ORGANISER")}>Deduct fees from the fund</button></div></div>
            </>}
            {step === 2 && <>
              <div><span className="field-label">What can people see?</span><div className="choice-options" style={{ marginTop: 8 }}>
                {[["FULL", "Names and amounts"], ["NAMES_ONLY", "Names, not amounts"], ["AMOUNTS_ONLY", "Amounts, not names"], ["TOTALS_ONLY", "Totals only"]].map(([value, label]) => <button key={value} type="button" className={`choice-option ${form.ledgerVisibility === value ? "selected" : ""}`} onClick={() => update("ledgerVisibility", value as DraftForm["ledgerVisibility"])}>{value === "FULL" || value === "AMOUNTS_ONLY" ? <Eye size={16} /> : <EyeOff size={16} />}{label}</button>)}
              </div></div>
              <label className="choice-option" style={{ alignItems: "flex-start" }}><input type="checkbox" checked={form.showRoster} onChange={(event) => update("showRoster", event.target.checked)} /><span><strong>Show the split roster</strong><br /><small className="text-muted">People can see each share and whether it has been paid.</small></span></label>
              <label className="choice-option" style={{ alignItems: "flex-start" }}><input type="checkbox" checked={form.showMessages} onChange={(event) => update("showMessages", event.target.checked)} /><span><strong>Show contributor messages</strong><br /><small className="text-muted">Messages may appear alongside public contributions.</small></span></label>
              <Field label="Passcode (optional)" name="passcode" type="password" placeholder="Only share this with your group" value={form.passcode} onChange={(value) => update("passcode", value)} hint="Use this when the fund should stay within a smaller group." />
              <Notice><LockKeyhole size={15} /> You can change visibility in the fund settings. Private names and amounts stay hidden on public pages.</Notice>
            </>}
            {error && <Notice tone="error">{error}</Notice>}
            {notice && <Notice tone="success">{notice}</Notice>}
            <div className="form-actions">
              {step > 0 ? <Button variant="quiet" onClick={() => { setError(""); setStep((current) => current - 1); }}>Back</Button> : <span />}
              <div className="action-row">
                <Button variant="outline" disabled={busy || !form.title.trim()} onClick={() => void saveDraft()}><Save size={15} /> Save draft</Button>
                <Button type="submit" disabled={busy}>{busy ? "Saving…" : step === steps.length - 1 ? "Save and publish" : "Continue"}</Button>
              </div>
            </div>
          </form>
        </section>
        <aside className="card card-pad">
          {form.coverImageUrl && <div style={{ height: 125, margin: "-4px 0 17px", borderRadius: 16, background: `center / cover no-repeat url("${form.coverImageUrl}")` }} aria-label="Cover image preview" />}
          <h2 className="section-title" style={{ marginTop: 8, fontSize: 28 }}>{form.title || "Your fund name"}</h2>
          <p className="text-muted text-small">{categories.find((category) => category.value === form.category)?.label} · {form.type === "SPLIT" ? "Split fund" : "Group fund"}</p>
          <div className="divider" />
          <p style={{ color: "var(--ink-soft)", fontSize: 12, lineHeight: 1.75 }}>{form.story || "Your short description will help people understand the reason for this group fund."}</p>
          <div className="divider" />
          <div className="list-row"><span className="list-row-main"><strong>Goal</strong><small>Contributions in {form.currency}</small></span><span className="list-row-end"><strong>{form.target ? `${form.currency} ${form.target}` : "No goal set"}</strong></span></div>
          <div className="list-row"><span className="list-row-main"><strong>Public record</strong><small>What people can see</small></span><span className="list-row-end"><strong>{form.ledgerVisibility.replaceAll("_", " ").toLowerCase()}</strong></span></div>
          <div className="list-row"><span className="list-row-main"><strong>Closing date</strong><small>When contributions stop</small></span><span className="list-row-end"><strong>{form.deadline || "Not set"}</strong></span></div>
          <div className="divider" />
          <Notice><CircleHelp size={15} /> After publishing, set up your verified payout details before requesting a payout.</Notice>
        </aside>
      </div>
    </AppShell>
  );
}
