"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  InstagramLogo,
  LinkedinLogo,
  XLogo,
} from "@phosphor-icons/react";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  CircleHelp,
  LoaderCircle,
  Menu,
  Moon,
  Plus,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link href="/" className={`brand ${inverse ? "brand-inverse" : ""}`} aria-label="riveflow home">
      <span className="brand-symbol" aria-hidden="true"><i /><i /><i /></span>
      <span>riveflow</span>
    </Link>
  );
}

export function Button({
  children,
  href,
  variant = "primary",
  type = "button",
  disabled,
  className = "",
  onClick,
}: {
  children: React.ReactNode;
  href?: string;
  variant?: "primary" | "dark" | "quiet" | "outline" | "light" | "danger";
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  const classes = `button button-${variant} ${className}`;
  if (href) return <Link href={href} className={classes}>{children}</Link>;
  return <button type={type} className={classes} disabled={disabled} onClick={onClick}>{children}</button>;
}

export function SiteHeader({ dark = false }: { dark?: boolean }) {
  const pathname = usePathname();
  const { user, signOutUser } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    }
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const stored = localStorage.getItem("riveflow-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const enabled = stored ? stored === "dark" : prefersDark;
    setIsDark(enabled);
    document.documentElement.classList.toggle("dark", enabled);
  }, []);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (menuOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [menuOpen]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    const onClose = () => setMenuOpen(false);
    dialog.addEventListener("close", onClose);
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype)) pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("close", onClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  function toggleTheme() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("riveflow-theme", next ? "dark" : "light");
  }

  const appLinks = pathname.startsWith("/app") || pathname === "/me" || pathname === "/admin";
  const isNewFund = pathname === "/app/new";

  useEffect(() => {
    if (!user || !appLinks) return;
    const warm = () => {
      api.prefetch("/flows");
      api.prefetch("/users/me");
      api.prefetch("/users/me/verification");
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm, { timeout: 1200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 350);
    return () => window.clearTimeout(timer);
  }, [user, appLinks]);

  return (
    <header
      className={`site-header ${dark ? "site-header-dark" : ""} ${appLinks ? "app-header" : ""}`}
      style={{ backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" }}
    >
      <div className="nav-shell">
        <Brand inverse={dark} />
        {appLinks && (
          <nav className="nav-links" aria-label="Main navigation">
            <Link href="/app" onMouseEnter={() => api.prefetch("/flows")} onFocus={() => api.prefetch("/flows")}>My funds</Link>
            <Link href="/app/payouts" onMouseEnter={() => api.prefetch("/flows")} onFocus={() => api.prefetch("/flows")}>Payouts</Link>
            <Link href="/app/verify" onMouseEnter={() => api.prefetch("/users/me/verification")} onFocus={() => api.prefetch("/users/me/verification")}>Trust &amp; safety</Link>
            <Link href="/app/account" onMouseEnter={() => api.prefetch("/users/me")} onFocus={() => api.prefetch("/users/me")}>Account</Link>
            {user && (
              <button type="button" className="nav-signout" onClick={() => void signOutUser()}>
                Sign out
              </button>
            )}
          </nav>
        )}
        <div className="nav-actions">
          <button type="button" className="icon-button theme-toggle" aria-label="Toggle dark mode" onClick={toggleTheme}>
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {appLinks ? (
            isNewFund ? (
              <Button href="/app" variant="outline" className="nav-cta">My funds</Button>
            ) : (
              <Button href="/app/new" variant="primary" className="nav-cta"><Plus size={15} /> Start a fund</Button>
            )
          ) : user ? (
            <>
              <Link href="/app" className="nav-signin-link">Open app</Link>
              <Button href="/app/new" variant="primary" className="nav-cta">Start a fund</Button>
            </>
          ) : (
            <>
              <Link href="/auth?returnTo=/app" className="nav-signin-link">Sign in</Link>
              <Button href="/auth?returnTo=/app/new" variant="primary" className="nav-cta">Start a fund</Button>
            </>
          )}
          {appLinks && (
            <button
              type="button"
              className="icon-button menu-toggle"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          )}
        </div>
      </div>

      {appLinks && (
      <dialog
        ref={drawerRef}
        id="mobile-nav-drawer"
        className="nav-drawer"
        aria-label="Navigation menu"
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="nav-drawer-head">
          <span className="nav-drawer-title">Menu</span>
          <button type="button" className="icon-button" aria-label="Close menu" autoFocus onClick={() => setMenuOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav className="nav-drawer-links" aria-label="Mobile navigation" onClick={() => setMenuOpen(false)}>
          {appLinks || user ? (
            <>
              <Link href="/app" className={pathname === "/app" ? "active" : undefined}>My funds</Link>
              <Link href="/app/new" className={pathname === "/app/new" ? "active" : undefined}>Start a fund</Link>
              <Link href="/app/payouts" className={pathname === "/app/payouts" ? "active" : undefined}>Payouts</Link>
              <Link href="/app/verify" className={pathname === "/app/verify" ? "active" : undefined}>Trust &amp; safety</Link>
              <Link href="/app/account" className={pathname === "/app/account" ? "active" : undefined}>Account</Link>
            </>
          ) : (
            <>
              <Link href="/#how-it-works">How it works</Link>
              <Link href="/#cross-border">Cross-border</Link>
              <Link href="/fees">Fee calculator</Link>
              <Link href="/#faq">Common questions</Link>
            </>
          )}
        </nav>
        <div className="nav-drawer-foot">
          {user ? (
            <>
              {!appLinks && <Button href="/app" variant="primary" onClick={() => setMenuOpen(false)}>Open app</Button>}
              <Button
                variant="outline"
                onClick={() => {
                  setMenuOpen(false);
                  void signOutUser();
                }}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <Button href="/auth?returnTo=/app/new" variant="primary" onClick={() => setMenuOpen(false)}>Start a fund</Button>
              <Button href="/auth?returnTo=/app" variant="outline" onClick={() => setMenuOpen(false)}>Sign in</Button>
            </>
          )}
        </div>
      </dialog>
      )}
    </header>
  );
}

export function AppShell({ children, title, backHref }: { children: React.ReactNode; title?: string; backHref?: string }) {
  return (
    <>
      <SiteHeader />
      <main className="app-content">
        {title && <div className="app-page-heading">{backHref && <Link className="back-link" href={backHref}><ChevronLeft size={17} /> Back</Link>}<h1>{title}</h1></div>}
        {children}
      </main>
      <Footer />
    </>
  );
}

export function Footer() {
  return (
    <footer className="site-footer-minimal">
      <div className="footer-minimal-inner">
        <div className="footer-minimal-brand">
          <Brand />
          <p>Experience better group collections and fund pooling.</p>
          <span>© {new Date().getFullYear()} riveflow</span>
        </div>
        <nav className="footer-minimal-links" aria-label="Footer">
          <Link href="/terms">Terms &amp; Conditions</Link>
          <Link href="/compliance">Compliance</Link>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/contact">Contact us</Link>
        </nav>
        <div className="footer-socials" aria-label="Social links">
          <a href="https://x.com" target="_blank" rel="noopener noreferrer" aria-label="X (Twitter)">
            <XLogo size={18} weight="regular" />
          </a>
          <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" aria-label="Instagram">
            <InstagramLogo size={18} weight="regular" />
          </a>
          <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">
            <LinkedinLogo size={18} weight="regular" />
          </a>
        </div>
      </div>
    </footer>
  );
}

export function Field({
  label,
  name,
  type = "text",
  placeholder,
  required,
  value,
  onChange,
  onBlur,
  hint,
  error,
  min,
  max,
  minLength,
  disabled,
  as = "input",
  rows = 4,
  icon,
  trailing,
  autoComplete,
  inputMode,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  hint?: string;
  error?: string;
  min?: string;
  max?: string;
  minLength?: number;
  disabled?: boolean;
  as?: "input" | "textarea";
  rows?: number;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  autoComplete?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  const fieldId = useId();
  const describedBy = [
    error ? `${fieldId}-error` : "",
    hint ? `${fieldId}-hint` : "",
  ].filter(Boolean).join(" ") || undefined;

  return (
    <div className="field">
      <label className="field-label" htmlFor={fieldId}>
        {label}{required && <span className="required-mark"> *</span>}
      </label>
      {as === "textarea" ? (
        <textarea
          id={fieldId}
          name={name}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          onBlur={onBlur}
          rows={rows}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
      ) : (
        <div className="field-control-wrap">
          {icon && <span className="field-icon-badge" aria-hidden="true">{icon}</span>}
          <input
            id={fieldId}
            className={[icon ? "has-prefix" : "", trailing ? "has-trailing" : ""].filter(Boolean).join(" ") || undefined}
            name={name}
            type={type}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            value={value}
            autoComplete={autoComplete}
            inputMode={inputMode}
            onChange={(event) => onChange?.(event.target.value)}
            onBlur={onBlur}
            min={min}
            max={max}
            minLength={minLength}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
          {trailing && <span className="field-trailing">{trailing}</span>}
        </div>
      )}
      {error && (
        <span id={`${fieldId}-error`} className="field-error" role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          <span>{error}</span>
        </span>
      )}
      {hint && <span id={`${fieldId}-hint`} className="field-hint">{hint}</span>}
    </div>
  );
}

export function CheckboxField({
  name,
  label,
  defaultChecked,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  return (
    <label className="checkbox-tile">
      <input
        name={name}
        type="checkbox"
        defaultChecked={defaultChecked}
        checked={checked}
        onChange={onChange ? (event) => onChange(event.target.checked) : undefined}
      />
      <span>{label}</span>
    </label>
  );
}

export function SheetModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();

    const handleClose = () => closeRef.current();
    dialog.addEventListener("close", handleClose);

    // Fallback for browsers without <dialog closedby="any">
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype)) pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype) && pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="modal-heading">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" onClick={() => dialogRef.current?.close()} aria-label="Close dialog">
          <X size={18} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function SelectField({
  label,
  name,
  value,
  onChange,
  options,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select name={name} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "error" | "success" }) {
  return <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : "status"}>{children}</div>;
}

export function Loading({ label = "Loading your details" }: { label?: string }) {
  return <div className="loading-state"><LoaderCircle size={23} className="spinner" /><span>{label}</span></div>;
}

export function EmptyState({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return <div className="empty-state"><span className="empty-mark"><CircleHelp size={20} /></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}

export function StatusNotice({ children }: { children: React.ReactNode }) {
  return <div className="success-check"><Check size={17} />{children}</div>;
}

export function PageError({ message }: { message: string }) {
  return <Notice tone="error">{message}</Notice>;
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "primary",
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <SheetModal title={title} onClose={onCancel}>
      <p style={{ margin: 0, color: "var(--ink-soft)", fontSize: 14, lineHeight: 1.6 }}>{message}</p>
      <div className="form-actions" style={{ marginTop: 8 }}>
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button type="button" variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} disabled={busy}>
          {busy ? "Please wait..." : confirmLabel}
        </Button>
      </div>
    </SheetModal>
  );
}

export function PromptModal({
  title,
  message,
  label,
  placeholder,
  confirmLabel = "Submit",
  cancelLabel = "Cancel",
  busy = false,
  onSubmit,
  onCancel,
}: {
  title: string;
  message?: string;
  label: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!value.trim()) {
      setError(`Please enter ${label.toLowerCase()} before continuing.`);
      return;
    }
    onSubmit(value.trim());
  }

  return (
    <SheetModal title={title} onClose={onCancel}>
      <form className="form-stack" noValidate onSubmit={handleSubmit}>
        {message && <p style={{ margin: 0, color: "var(--ink-soft)", fontSize: 14, lineHeight: 1.6 }}>{message}</p>}
        <Field
          label={label}
          name="promptValue"
          placeholder={placeholder}
          value={value}
          onChange={(next) => {
            setValue(next);
            if (error) setError("");
          }}
          error={error}
          required
        />
        <div className="form-actions">
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Please wait..." : confirmLabel}
          </Button>
        </div>
      </form>
    </SheetModal>
  );
}
