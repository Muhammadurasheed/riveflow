"use client";

import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  Check,
  CircleHelp,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  LockKeyhole,
  Plus,
  ReceiptText,
  Save,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { AppShell, Button, ConfirmModal, Field, Notice, SelectField } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { compressImageDataUrl, uploadFlowImage, validateImageFile } from "@/lib/image-upload";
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

type DraftMember = {
  id: string;
  name: string;
  contact: string;
  share: string;
};

type DraftForm = {
  type: FlowType;
  category: Category;
  title: string;
  story: string;
  referenceUrl: string;
  coverImageUrl: string;
  galleryUrls: string[];
  target: string;
  currency: string;
  deadline: string;
  feePayer: "CONTRIBUTOR" | "ORGANISER";
  ledgerVisibility: "FULL" | "NAMES_ONLY" | "AMOUNTS_ONLY" | "TOTALS_ONLY";
  showRoster: boolean;
  showMessages: boolean;
  passcode: string;
  members: DraftMember[];
};

type FieldErrors = Partial<Record<"title" | "referenceUrl" | "target" | "deadline" | "passcode" | "members" | "memberName" | "memberShare", string>>;

const defaultForm: DraftForm = {
  type: "POOL",
  category: "FAMILY",
  title: "",
  story: "",
  referenceUrl: "",
  coverImageUrl: "",
  galleryUrls: [],
  target: "",
  currency: "NGN",
  deadline: "",
  feePayer: "CONTRIBUTOR",
  ledgerVisibility: "FULL",
  showRoster: true,
  showMessages: true,
  passcode: "",
  members: [],
};

const steps = ["About the fund", "Goal and timing", "Privacy and review"];

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function buildStory(story: string, referenceUrl: string): string {
  const trimmedStory = story.trim();
  const trimmedRef = referenceUrl.trim();
  if (!trimmedRef) return trimmedStory;
  if (trimmedStory.includes(trimmedRef)) return trimmedStory;
  return trimmedStory ? `${trimmedStory}\n\nReference: ${trimmedRef}` : `Reference: ${trimmedRef}`;
}

function flowPayload(form: DraftForm) {
  return {
    type: form.type,
    category: form.category,
    title: form.title.trim(),
    story: buildStory(form.story, form.referenceUrl),
    coverImageUrl: form.coverImageUrl && !form.coverImageUrl.startsWith("data:") ? form.coverImageUrl : undefined,
    galleryUrls: form.galleryUrls.filter((url) => !url.startsWith("data:")),
    currency: form.currency,
    acceptedPaymentCurrencies: [form.currency],
    targetKobo: form.target.trim() ? toMinorUnits(form.target.trim()) : undefined,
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

function NewFundWizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, ready } = useAuth();
  const [form, setForm] = useState<DraftForm>(defaultForm);
  const [step, setStep] = useState(0);
  const [flowId, setFlowId] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [memberName, setMemberName] = useState("");
  const [memberContact, setMemberContact] = useState("");
  const [memberShare, setMemberShare] = useState("");

  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef(form);
  const flowIdRef = useRef("");
  const autoSaveLock = useRef(false);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  formRef.current = form;

  useEffect(() => {
    if (ready && !user) router.replace("/auth?returnTo=/app/new");
    try {
      const saved = localStorage.getItem("riveflow-new-fund");
      const category = localStorage.getItem("riveflow-category") as Category | null;
      const requestedType = searchParams.get("type");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<DraftForm>;
        setForm((current) => ({
          ...current,
          ...parsed,
          type: requestedType === "SPLIT" || requestedType === "POOL" ? requestedType : parsed.type || current.type,
        }));
      } else {
        setForm((current) => ({
          ...current,
          type: requestedType === "SPLIT" || requestedType === "POOL" ? requestedType : current.type,
          category: category && categories.some((option) => option.value === category) ? category : current.category,
        }));
      }
    } catch {
      localStorage.removeItem("riveflow-new-fund");
    }
  }, [ready, user, router, searchParams]);

  useEffect(() => {
    if (form.title || form.story || form.target || form.members.length) {
      localStorage.setItem("riveflow-new-fund", JSON.stringify(form));
    }
  }, [form]);

  async function ensureDraftId(current: DraftForm): Promise<string> {
    if (flowIdRef.current) return flowIdRef.current;
    const created = await api.post<Flow>("/flows", {
      type: current.type,
      category: current.category,
      title: current.title.trim() || "Untitled group fund",
    });
    flowIdRef.current = created.id;
    setFlowId(created.id);
    return created.id;
  }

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
        const currentId = await ensureDraftId(current);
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

  function clearFieldError(key: keyof FieldErrors) {
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function validateStep(targetStep: number): FieldErrors {
    const errors: FieldErrors = {};
    if (targetStep === 0) {
      if (!form.title.trim()) {
        errors.title = "Give your group fund a clear name before continuing.";
      }
      if (form.referenceUrl.trim() && !isValidHttpUrl(form.referenceUrl.trim())) {
        errors.referenceUrl = "Enter a full website link starting with https:// or http://.";
      }
    }
    if (targetStep === 1) {
      const cleanTarget = form.target.trim();
      if (cleanTarget && (!/^\d+(\.\d{1,2})?$/.test(cleanTarget) || Number(cleanTarget) < 1)) {
        errors.target = "Enter a goal amount of at least 1, using numbers like 2500 or 2500.00.";
      }
      if (form.deadline) {
        const today = new Date().toISOString().slice(0, 10);
        if (form.deadline < today) {
          errors.deadline = "Choose today or a future date for the closing date.";
        }
      }
      if (form.type === "SPLIT" && form.members.length === 0) {
        errors.members = "Add at least one contributor to your split fund before continuing.";
      }
    }
    if (targetStep === 2) {
      if (form.passcode && form.passcode.length < 4) {
        errors.passcode = "Use at least four characters for the passcode, or leave it blank.";
      }
      if (form.type === "SPLIT" && form.members.length === 0) {
        errors.members = "A split fund needs at least one contributor. Go back to Goal and timing to add one.";
      }
    }
    return errors;
  }

  async function handleCoverUpload(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    setError("");
    setUploadingCover(true);
    try {
      validateImageFile(file);
      const id = await ensureDraftId(formRef.current);
      try {
        const url = await uploadFlowImage(id, file);
        update("coverImageUrl", url);
        setNotice("Cover photo uploaded.");
      } catch {
        const preview = await compressImageDataUrl(file);
        update("coverImageUrl", preview);
        setNotice("Cover photo attached for preview.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not attach this photo.");
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  }

  async function handleGalleryUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError("");
    setUploadingGallery(true);
    try {
      const id = await ensureDraftId(formRef.current);
      const added: string[] = [];
      for (const file of Array.from(fileList).slice(0, 6)) {
        validateImageFile(file);
        try {
          added.push(await uploadFlowImage(id, file));
        } catch {
          added.push(await compressImageDataUrl(file));
        }
      }
      update("galleryUrls", [...formRef.current.galleryUrls, ...added].slice(0, 6));
      setNotice(`${added.length} photo${added.length === 1 ? "" : "s"} attached.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not attach one of the selected photos.");
    } finally {
      setUploadingGallery(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  }

  function addDraftMember() {
    const nextErrors: FieldErrors = {};
    if (!memberName.trim()) {
      nextErrors.memberName = "Enter the contributor's name.";
    }
    if (memberShare.trim() && (!/^\d+(\.\d{1,2})?$/.test(memberShare.trim()) || Number(memberShare.trim()) <= 0)) {
      nextErrors.memberShare = "Enter a valid share amount, like 5000 or 5000.00.";
    }
    if (nextErrors.memberName || nextErrors.memberShare) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrors }));
      return;
    }
    const created: DraftMember = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: memberName.trim(),
      contact: memberContact.trim(),
      share: memberShare.trim(),
    };
    update("members", [...form.members, created]);
    setMemberName("");
    setMemberContact("");
    setMemberShare("");
    setFieldErrors((prev) => ({ ...prev, memberName: undefined, memberShare: undefined, members: undefined }));
  }

  function removeDraftMember(memberId: string) {
    update("members", form.members.filter((m) => m.id !== memberId));
  }

  async function saveDraft(publish = false) {
    const errors = validateStep(publish ? 2 : step);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError(Object.values(errors)[0] || "Check the highlighted fields before continuing.");
      return;
    }
    setFieldErrors({});
    setError("");
    setNotice("");
    setBusy(true);
    while (autoSaveLock.current) await new Promise((resolve) => setTimeout(resolve, 100));
    autoSaveLock.current = true;
    try {
      const id = await ensureDraftId(form);
      const flow = await api.patch<Flow>(`/flows/${id}`, flowPayload(form));

      if (publish) {
        if (form.type === "SPLIT" && form.members.length > 0) {
          const existing = await api.get<components["schemas"]["MemberResponseDto"][]>(`/flows/${flow.id}/members`);
          if (existing.length === 0) {
            for (const member of form.members) {
              await api.post(`/flows/${flow.id}/members`, {
                name: member.name,
                contact: member.contact || undefined,
                expectedCurrency: form.currency,
                shareKobo: member.share ? toMinorUnits(member.share) : undefined,
              });
            }
          }
        }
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

  async function confirmDeleteDraft() {
    setBusy(true);
    try {
      if (flowIdRef.current) {
        await api.delete(`/flows/${flowIdRef.current}`);
      }
      localStorage.removeItem("riveflow-new-fund");
      setDeleteOpen(false);
      router.replace("/app");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The draft could not be deleted.");
      setDeleteOpen(false);
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (step < steps.length - 1) {
      const errors = validateStep(step);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        setError(Object.values(errors)[0] || "Check the highlighted fields before continuing.");
        return;
      }
      setFieldErrors({});
      setError("");
      setStep((current) => current + 1);
      return;
    }
    void saveDraft(true);
  }

  if (!ready || !user) return null;

  return (
    <AppShell>
      <div className="page-intro">
        <div>
          <h1>Make the purpose clear.</h1>
          <p>Your progress is saved on this device. Save a draft to keep it in your workspace.</p>
        </div>
        {flowId && (
          <Button type="button" variant="quiet" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} /> Discard draft
          </Button>
        )}
      </div>

      <div className="content-grid two">
        <section className="card card-pad">
          <div className="tab-row" aria-label="Fund setup steps">
            {steps.map((label, index) => (
              <button
                key={label}
                type="button"
                className={`tab-button ${index === step ? "active" : ""}`}
                onClick={() => index < step && setStep(index)}
              >
                {index < step ? <Check size={14} aria-hidden="true" /> : <span>{index + 1}.</span>}
                <span>{label}</span>
              </button>
            ))}
          </div>

          <form className="wizard-form" noValidate onSubmit={onSubmit}>
            {step === 0 && (
              <>
                <div>
                  <span className="field-label">What are you starting?</span>
                  <div className="choice-options" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className={`choice-option ${form.type === "POOL" ? "selected" : ""}`}
                      onClick={() => update("type", "POOL")}
                    >
                      <UsersRound size={17} /> Group fund
                    </button>
                    <button
                      type="button"
                      className={`choice-option ${form.type === "SPLIT" ? "selected" : ""}`}
                      onClick={() => update("type", "SPLIT")}
                    >
                      <ReceiptText size={17} /> Split fund
                    </button>
                  </div>
                </div>

                <Field
                  label="Fund name"
                  name="title"
                  placeholder="e.g. Help with Nana’s hospital visit"
                  required
                  value={form.title}
                  error={fieldErrors.title}
                  onChange={(value) => {
                    update("title", value);
                    clearFieldError("title");
                  }}
                />

                <SelectField
                  label="Category"
                  name="category"
                  value={form.category}
                  onChange={(value) => update("category", value as Category)}
                  options={categories}
                />

                <Field
                  label="What should people know?"
                  name="story"
                  placeholder="Share a little context. You can add updates later."
                  as="textarea"
                  value={form.story}
                  onChange={(value) => update("story", value)}
                  hint="A few clear sentences help people understand what the group is supporting."
                />

                <Field
                  label="Reference link (optional)"
                  name="referenceUrl"
                  type="url"
                  icon={<Link2 size={16} />}
                  placeholder="https://example.com/event-details"
                  value={form.referenceUrl}
                  error={fieldErrors.referenceUrl}
                  onChange={(value) => {
                    update("referenceUrl", value);
                    clearFieldError("referenceUrl");
                  }}
                  hint="Optional website, invoice page, or event link participants can check."
                />

                <div className="field">
                  <span className="field-label">Cover photo (optional)</span>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    onChange={(event) => void handleCoverUpload(event.target.files)}
                  />
                  {form.coverImageUrl ? (
                    <div className="upload-preview-card">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={form.coverImageUrl} alt="Selected cover preview" />
                      <div className="upload-preview-bar">
                        <span className="text-muted text-small">Cover photo attached</span>
                        <div className="action-row">
                          <Button type="button" variant="outline" onClick={() => coverInputRef.current?.click()} disabled={uploadingCover}>
                            Replace
                          </Button>
                          <Button type="button" variant="quiet" onClick={() => update("coverImageUrl", "")}>
                            Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="upload-zone"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={uploadingCover}
                    >
                      <ImagePlus size={20} />
                      <strong>{uploadingCover ? "Uploading photo..." : "Choose a cover photo from your device"}</strong>
                      <span>JPG, PNG, or WebP up to 12 MB</span>
                    </button>
                  )}
                </div>

                <div className="field">
                  <span className="field-label">More photos (optional)</span>
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    style={{ display: "none" }}
                    onChange={(event) => void handleGalleryUpload(event.target.files)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={uploadingGallery || form.galleryUrls.length >= 6}
                  >
                    <ImagePlus size={16} />
                    {uploadingGallery ? "Attaching photos..." : "Add photos from your device"}
                  </Button>
                  {form.galleryUrls.length > 0 && (
                    <div className="gallery-thumb-grid">
                      {form.galleryUrls.map((url, index) => (
                        <div className="gallery-thumb" key={`${url.slice(0, 24)}-${index}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt={`Attached photo ${index + 1}`} />
                          <button
                            type="button"
                            className="gallery-thumb-remove"
                            aria-label={`Remove photo ${index + 1}`}
                            onClick={() => update("galleryUrls", form.galleryUrls.filter((_, idx) => idx !== index))}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <span className="field-hint">Up to 6 photos from your storage to help tell the story.</span>
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div className="wizard-section-card">
                  <strong style={{ fontSize: 13 }}>
                    {form.type === "SPLIT" ? "Set a shared goal and add contributors" : "Set a goal, if you have one"}
                  </strong>
                  <p className="text-muted text-small" style={{ margin: "6px 0 0" }}>
                    {form.type === "SPLIT"
                      ? "Split funds need at least one contributor on the roster before publishing."
                      : "People will see how the group is getting along."}
                  </p>
                </div>

                <Field
                  label="Goal amount"
                  name="target"
                  type="text"
                  inputMode="decimal"
                  placeholder="e.g. 2500.00"
                  value={form.target}
                  error={fieldErrors.target}
                  onChange={(value) => {
                    update("target", value);
                    clearFieldError("target");
                  }}
                  hint="Optional. Leave this blank if there is no fixed target."
                />

                <SelectField
                  label="Fund currency"
                  name="currency"
                  value={form.currency}
                  onChange={(value) => update("currency", value)}
                  options={[
                    { value: "NGN", label: "Nigerian naira (NGN)" },
                    { value: "GHS", label: "Ghanaian cedi (GHS)" },
                    { value: "KES", label: "Kenyan shilling (KES)" },
                    { value: "USD", label: "US dollar (USD)" },
                  ]}
                />

                <Field
                  label="Closing date (optional)"
                  name="deadline"
                  type="date"
                  icon={<Calendar size={16} />}
                  placeholder="YYYY-MM-DD"
                  value={form.deadline}
                  error={fieldErrors.deadline}
                  onChange={(value) => {
                    update("deadline", value);
                    clearFieldError("deadline");
                  }}
                  min={new Date().toISOString().slice(0, 10)}
                  hint="Optional. Contributions stop automatically at 11:59 PM on this date."
                />

                <div className="field">
                  <span className="field-label">Who covers payment fees?</span>
                  <div className="fee-choice-grid">
                    <button
                      type="button"
                      className={`fee-choice-card ${form.feePayer === "CONTRIBUTOR" ? "selected" : ""}`}
                      onClick={() => update("feePayer", "CONTRIBUTOR")}
                    >
                      <span className="fee-choice-head">
                        <strong>Contributors cover fees</strong>
                        <span className="fee-choice-badge">Recommended</span>
                      </span>
                      <p>Processing fees are shown clearly at checkout so your fund receives 100% of every contribution.</p>
                    </button>
                    <button
                      type="button"
                      className={`fee-choice-card ${form.feePayer === "ORGANISER" ? "selected" : ""}`}
                      onClick={() => update("feePayer", "ORGANISER")}
                    >
                      <span className="fee-choice-head">
                        <strong>Deduct from the fund</strong>
                        <span className="fee-choice-badge">Net payout</span>
                      </span>
                      <p>Contributors pay the exact amount they enter, and processing fees are deducted from the fund total.</p>
                    </button>
                  </div>
                </div>

                {form.type === "SPLIT" && (
                  <div className="wizard-section-card" style={{ display: "grid", gap: 14 }}>
                    <div>
                      <strong style={{ fontSize: 13 }}>Split contributors ({form.members.length})</strong>
                      <p className="text-muted text-small" style={{ margin: "4px 0 0" }}>
                        Add everyone sharing this cost. You can also invite or edit shares later.
                      </p>
                    </div>

                    {form.members.length > 0 && (
                      <div className="member-draft-list">
                        {form.members.map((member) => (
                          <div className="member-draft-row" key={member.id}>
                            <div>
                              <strong>{member.name}</strong>
                              <small>
                                {member.share ? `${form.currency} ${member.share}` : "Flexible share"}
                                {member.contact ? ` · ${member.contact}` : ""}
                              </small>
                            </div>
                            <Button
                              type="button"
                              variant="quiet"
                              onClick={() => removeDraftMember(member.id)}
                            >
                              Remove
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="content-grid two">
                      <Field
                        label="Contributor name"
                        name="memberName"
                        placeholder="e.g. Tunde Adebayo"
                        value={memberName}
                        error={fieldErrors.memberName}
                        onChange={(value) => {
                          setMemberName(value);
                          clearFieldError("memberName");
                        }}
                      />
                      <Field
                        label={`Share (${form.currency}, optional)`}
                        name="memberShare"
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 5000"
                        value={memberShare}
                        error={fieldErrors.memberShare}
                        onChange={(value) => {
                          setMemberShare(value);
                          clearFieldError("memberShare");
                        }}
                      />
                    </div>
                    <Field
                      label="Phone or email (optional)"
                      name="memberContact"
                      placeholder="For sending their personal payment link"
                      value={memberContact}
                      onChange={setMemberContact}
                    />
                    {fieldErrors.members && (
                      <Notice tone="error">{fieldErrors.members}</Notice>
                    )}
                    <div>
                      <Button type="button" variant="outline" onClick={addDraftMember}>
                        <Plus size={16} /> Add contributor
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <span className="field-label">What can people see?</span>
                  <div className="choice-options" style={{ marginTop: 8 }}>
                    {[
                      ["FULL", "Names and amounts"],
                      ["NAMES_ONLY", "Names, not amounts"],
                      ["AMOUNTS_ONLY", "Amounts, not names"],
                      ["TOTALS_ONLY", "Totals only"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={`choice-option ${form.ledgerVisibility === value ? "selected" : ""}`}
                        onClick={() => update("ledgerVisibility", value as DraftForm["ledgerVisibility"])}
                      >
                        {value === "FULL" || value === "AMOUNTS_ONLY" ? <Eye size={16} /> : <EyeOff size={16} />}
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="choice-option" style={{ alignItems: "flex-start" }}>
                  <input
                    type="checkbox"
                    checked={form.showRoster}
                    onChange={(event) => update("showRoster", event.target.checked)}
                  />
                  <span>
                    <strong>Show the split roster</strong>
                    <br />
                    <small className="text-muted">People can see each share and whether it has been paid.</small>
                  </span>
                </label>

                <label className="choice-option" style={{ alignItems: "flex-start" }}>
                  <input
                    type="checkbox"
                    checked={form.showMessages}
                    onChange={(event) => update("showMessages", event.target.checked)}
                  />
                  <span>
                    <strong>Show contributor messages</strong>
                    <br />
                    <small className="text-muted">Messages may appear alongside public contributions.</small>
                  </span>
                </label>

                <Field
                  label="Passcode (optional)"
                  name="passcode"
                  type="password"
                  placeholder="Only share this with your group"
                  value={form.passcode}
                  error={fieldErrors.passcode}
                  onChange={(value) => {
                    update("passcode", value);
                    clearFieldError("passcode");
                  }}
                  hint="Use this when the fund should stay within a smaller group."
                />

                {form.type === "SPLIT" && fieldErrors.members && (
                  <Notice tone="error">{fieldErrors.members}</Notice>
                )}

                <Notice>
                  <LockKeyhole size={15} />
                  <span>You can change visibility in the fund settings. Private names and amounts stay hidden on public pages.</span>
                </Notice>
              </>
            )}

            {error && <Notice tone="error">{error}</Notice>}
            {notice && <Notice tone="success">{notice}</Notice>}

            <div className="wizard-actions">
              {step > 0 ? (
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    setError("");
                    setFieldErrors({});
                    setStep((current) => current - 1);
                  }}
                >
                  Back
                </Button>
              ) : (
                <span />
              )}
              <div className="wizard-actions-right">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !form.title.trim()}
                  onClick={() => void saveDraft(false)}
                >
                  <Save size={16} /> Save draft
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving..." : step === steps.length - 1 ? "Save and publish" : "Continue"}
                </Button>
              </div>
            </div>
          </form>
        </section>

        <aside className="card card-pad">
          {form.coverImageUrl && (
            <div
              style={{
                height: 150,
                margin: "-4px 0 18px",
                borderRadius: 16,
                background: `center / cover no-repeat url("${form.coverImageUrl}")`,
              }}
              aria-label="Cover image preview"
            />
          )}
          <h2 className="section-title" style={{ marginTop: 4, fontSize: 26 }}>
            {form.title || "Your fund name"}
          </h2>
          <p className="text-muted text-small">
            {categories.find((category) => category.value === form.category)?.label} ·{" "}
            {form.type === "SPLIT" ? "Split fund" : "Group fund"}
          </p>
          <div className="divider" />
          <p style={{ color: "var(--ink-soft)", fontSize: 13, lineHeight: 1.7 }}>
            {form.story || "Your short description will help people understand the reason for this group fund."}
          </p>
          {form.referenceUrl.trim() && (
            <p className="text-small" style={{ marginTop: 8 }}>
              <span className="text-muted">Reference: </span>
              <span style={{ overflowWrap: "anywhere" }}>{form.referenceUrl.trim()}</span>
            </p>
          )}
          <div className="divider" />
          <div className="list-row">
            <span className="list-row-main">
              <strong>Goal</strong>
              <small>Contributions in {form.currency}</small>
            </span>
            <span className="list-row-end">
              <strong>{form.target ? `${form.currency} ${form.target}` : "No goal set"}</strong>
            </span>
          </div>
          <div className="list-row">
            <span className="list-row-main">
              <strong>Public record</strong>
              <small>What people can see</small>
            </span>
            <span className="list-row-end">
              <strong>{form.ledgerVisibility.replaceAll("_", " ").toLowerCase()}</strong>
            </span>
          </div>
          <div className="list-row">
            <span className="list-row-main">
              <strong>Closing date</strong>
              <small>When contributions stop</small>
            </span>
            <span className="list-row-end">
              <strong>{form.deadline || "Not set"}</strong>
            </span>
          </div>
          {form.type === "SPLIT" && (
            <div className="list-row">
              <span className="list-row-main">
                <strong>Split contributors</strong>
                <small>Added to roster</small>
              </span>
              <span className="list-row-end">
                <strong>{form.members.length}</strong>
              </span>
            </div>
          )}
          <div className="divider" />
          <Notice>
            <CircleHelp size={15} />
            <span>After publishing, set up your verified payout details before requesting a payout.</span>
          </Notice>
        </aside>
      </div>

      {deleteOpen && (
        <ConfirmModal
          title="Discard this draft?"
          message="This draft and any details you entered will be permanently removed."
          confirmLabel="Discard draft"
          cancelLabel="Keep editing"
          tone="danger"
          busy={busy}
          onConfirm={() => void confirmDeleteDraft()}
          onCancel={() => setDeleteOpen(false)}
        />
      )}
    </AppShell>
  );
}

export default function NewFundPage() {
  return (
    <Suspense fallback={null}>
      <NewFundWizardInner />
    </Suspense>
  );
}
