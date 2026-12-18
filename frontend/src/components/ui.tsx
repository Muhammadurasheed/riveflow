"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  ChevronLeft,
  CircleHelp,
  LoaderCircle,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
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

  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [pathname]);

  useEffect(() => {
    const stored = localStorage.getItem("riveflow-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const enabled = stored ? stored === "dark" : prefersDark;
    setIsDark(enabled);
    document.documentElement.classList.toggle("dark", enabled);
  }, []);

  function toggleTheme() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("riveflow-theme", next ? "dark" : "light");
  }

  const appLinks = pathname.startsWith("/app") || pathname === "/me" || pathname === "/admin";
  return (
    <header
      className={`site-header ${dark ? "site-header-dark" : ""} ${appLinks ? "app-header" : ""}`}
      style={{ backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" }}
    >
      <div className="nav-shell">
        <Brand inverse={dark} />
        {appLinks && <nav id="site-navigation" className={`nav-links ${menuOpen ? "nav-open" : ""}`} aria-label="Main navigation" onClick={() => setMenuOpen(false)}>
          <Link href="/app">My funds</Link>
          <Link href="/app/verify">Trust & safety</Link>
          <Link href="/app/account">Account</Link>
          {user && <button className="nav-signout" onClick={() => void signOutUser()}><LogOut size={15} /> Sign out</button>}
        </nav>}
        <div className="nav-actions">
          <button className="icon-button theme-toggle" aria-label="Toggle dark mode" onClick={toggleTheme}>
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {!user && <Link href="/auth" className="nav-signin-link">Sign in</Link>}
          {user ? <Button href="/app" variant="primary" className="nav-cta">Open app</Button> : (
            <Button href="/auth" variant="primary" className="nav-cta">Start a fund</Button>
          )}
          {appLinks && <button className="icon-button menu-toggle" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="site-navigation" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>}
        </div>
      </div>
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
    <footer className="site-footer-rich">
      <div className="footer-grid">
        <div className="footer-brand-col">
          <Brand />
          <p>A clear place to collect together, split shared costs, and keep the record.</p>
        </div>
        <div className="footer-col">
          <h4>Product</h4>
          <ul>
            <li><Link href="/#how-it-works">How it works</Link></li>
            <li><Link href="/#cross-border">Cross-border map</Link></li>
            <li><Link href="/fees">Fee calculator</Link></li>
            <li><Link href="/auth">Start a fund</Link></li>
          </ul>
        </div>
        <div className="footer-col">
          <h4>Resources</h4>
          <ul>
            <li><Link href="/app/verify">Organiser verification</Link></li>
            <li><Link href="/status">Service status</Link></li>
            <li><Link href="/me">Contributor records</Link></li>
            <li><Link href="/#faq">Common questions</Link></li>
          </ul>
        </div>
        <div className="footer-col">
          <h4>Contact</h4>
          <ul>
            <li><a href="mailto:hello@riveflow.app">Contact us</a></li>
          </ul>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} riveflow</span>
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
  hint,
  min,
  max,
  minLength,
  disabled,
  as = "input",
  rows = 4,
  icon,
  trailing,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  hint?: string;
  min?: string;
  max?: string;
  minLength?: number;
  disabled?: boolean;
  as?: "input" | "textarea";
  rows?: number;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  autoComplete?: string;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}{required && <span className="required-mark"> *</span>}</span>
      {as === "textarea" ? (
        <textarea name={name} placeholder={placeholder} required={required} disabled={disabled} value={value} onChange={(event) => onChange?.(event.target.value)} rows={rows} />
      ) : (
        <div className="field-control-wrap">
          {icon && <span className="field-icon-badge" aria-hidden="true">{icon}</span>}
          <input
            className={icon ? "has-prefix" : undefined}
            name={name}
            type={type}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            value={value}
            autoComplete={autoComplete}
            onChange={(event) => onChange?.(event.target.value)}
            min={min}
            max={max}
            minLength={minLength}
          />
          {trailing && <span className="field-trailing">{trailing}</span>}
        </div>
      )}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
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
