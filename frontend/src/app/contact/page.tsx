"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mail, Send } from "lucide-react";
import { AppShell, Button, Field, Notice, SelectField } from "@/components/ui";

type FormErrors = Partial<Record<"name" | "email" | "message", string>>;

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("GENERAL");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [sent, setSent] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const next: FormErrors = {};
    if (!name.trim()) next.name = "Enter your name so we know how to address you.";
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address so we can reply.";
    }
    if (!message.trim() || message.trim().length < 10) {
      next.message = "Tell us a bit more (at least 10 characters) so we can help.";
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }
    setErrors({});
    setSent(true);
  }

  return (
    <AppShell backHref="/" title="Contact us">
      <div className="content-grid two">
        <section className="card card-pad">
          {sent ? (
            <div className="page-stack">
              <div className="receipt-icon" style={{ marginBottom: 0 }}>
                <CheckCircle2 size={22} />
              </div>
              <h2 style={{ margin: 0 }}>Message received</h2>
              <p className="text-muted" style={{ margin: 0, lineHeight: 1.7 }}>
                Thanks for reaching out, {name.trim()}. We will reply to <strong>{email.trim()}</strong> as soon as possible.
              </p>
              <div className="action-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSent(false);
                    setMessage("");
                  }}
                >
                  Send another message
                </Button>
                <Button href="/" variant="primary">Back to home</Button>
              </div>
            </div>
          ) : (
            <form className="form-stack" noValidate onSubmit={handleSubmit}>
              <h2 style={{ margin: 0 }}>Send us a message</h2>
              <p className="text-muted text-small" style={{ margin: 0 }}>
                Questions about a group fund, payouts, or verification? Write to us below.
              </p>
              <Field
                label="Your name"
                name="name"
                placeholder="e.g. Ada Obi"
                required
                value={name}
                error={errors.name}
                onChange={(val) => {
                  setName(val);
                  if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                }}
              />
              <Field
                label="Email address"
                name="email"
                type="email"
                placeholder="you@example.com"
                icon={<Mail size={17} />}
                required
                value={email}
                error={errors.email}
                onChange={(val) => {
                  setEmail(val);
                  if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                }}
              />
              <SelectField
                label="Topic"
                name="topic"
                value={topic}
                onChange={setTopic}
                options={[
                  { value: "GENERAL", label: "General question" },
                  { value: "PAYOUTS", label: "Payouts & settlement" },
                  { value: "VERIFICATION", label: "Organiser verification" },
                  { value: "PRIVACY", label: "Privacy or data request" },
                ]}
              />
              <Field
                label="How can we help?"
                name="message"
                as="textarea"
                rows={5}
                placeholder="Share your fund name or details so we can help quickly."
                required
                value={message}
                error={errors.message}
                onChange={(val) => {
                  setMessage(val);
                  if (errors.message) setErrors((p) => ({ ...p, message: undefined }));
                }}
              />
              <div>
                <Button type="submit">
                  <Send size={15} /> Send message
                </Button>
              </div>
            </form>
          )}
        </section>

        <aside className="card card-pad page-stack" style={{ alignContent: "start" }}>
          <h2 style={{ margin: 0 }}>Direct support</h2>
          <p className="text-muted text-small" style={{ margin: 0, lineHeight: 1.75 }}>
            If you prefer email, you can also reach our support team at{" "}
            <strong>hello@riveflow.app</strong>.
          </p>
          <Notice>
            <span>Include your receipt code or fund title when asking about a specific payment.</span>
          </Notice>
          <div>
            <Link href="/" className="text-link">
              <ArrowLeft size={14} /> Back to home
            </Link>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
