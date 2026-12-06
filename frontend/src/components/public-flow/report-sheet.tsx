'use client';

import { AlertCircle, CheckCircle2, Flag, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type CreateReportResponseDto = components['schemas']['CreateReportResponseDto'];

interface ReportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowSlug: string;
  flowTitle: string;
  onFlowFrozen?: () => void;
}

const REPORT_REASONS = [
  'Suspected impersonation or scam',
  'Mismatched recipient or bank account',
  'Duplicate or unauthorized group collection',
  'Abusive or misleading medical/emergency claim',
  'Other safety concern',
];

export function ReportSheet({
  open,
  onOpenChange,
  flowSlug,
  flowTitle,
  onFlowFrozen,
}: ReportSheetProps) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateReportResponseDto | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (details.trim().length < 10) {
      setError('Please describe your concern in at least 10 characters so Rive Ops can review.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.POST('/public/flows/{slug}/reports', {
        params: { path: { slug: flowSlug } },
        body: {
          reason,
          details: details.trim(),
          reporterContact: reporterContact.trim() || undefined,
        },
      });
      const created = await unwrapApi(res);
      setResult(created);
      if (created.flowFrozen) {
        onFlowFrozen?.();
      }
    } catch (err) {
      setError(extractApiError(err, 'Could not submit your report right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setResult(null);
    setError(null);
    setDetails('');
    setReporterContact('');
    onOpenChange(false);
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(next) => (!next ? resetAndClose() : onOpenChange(true))}
      title="Report concern"
      description={`Flag "${flowTitle}" for RiveFlow Trust & Safety review. Reports are confidential.`}
      footer={
        result ? (
          <Button type="button" variant="primary" className="w-full" onClick={resetAndClose}>
            Done
          </Button>
        ) : (
          <div className="space-y-2.5">
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <Button
              type="submit"
              form="riveflow-report-form"
              variant="danger"
              className="w-full"
              loading={submitting}
            >
              <Flag className="h-4 w-4" />
              Submit confidential report
            </Button>
          </div>
        )
      }
    >
      {result ? (
        <div
          className={`space-y-3 rounded-2xl border p-5 text-sm ${
            result.flowFrozen
              ? 'border-danger/30 bg-danger/8 text-ink-950'
              : 'border-verified/30 bg-verified/10 text-ink-950'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {result.flowFrozen ? (
              <>
                <ShieldAlert className="h-5 w-5 text-danger" />
                Flow paused for urgent safety review
              </>
            ) : (
              <>
                <CheckCircle2 className="h-5 w-5 text-verified" />
                Report logged for Rive Ops
              </>
            )}
          </div>
          <p className="text-xs leading-relaxed text-ink-600">
            {result.flowFrozen
              ? 'Multiple independent safety reports paused contributions and payouts on this Flow while Rive Ops verifies the organiser and destination account.'
              : 'Thank you for helping keep collective payments safe. Our Trust & Safety team reviews every report promptly.'}
          </p>
          <p className="font-mono text-[11px] text-ink-400">Reference: {result.reportId}</p>
        </div>
      ) : (
        <form id="riveflow-report-form" onSubmit={handleSubmit} className="space-y-4">
          <Field label="What is your concern?" required>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
            >
              {REPORT_REASONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Details"
            required
            hint="Share context such as screenshots, mismatched names, or impersonated identity (10–800 characters)."
          >
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={4}
              maxLength={800}
              placeholder="Explain what looks wrong or unsafe about this Flow..."
              className="w-full rounded-[12px] border border-line bg-surface p-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
            />
          </Field>

          <Field
            label="Your email or phone (optional)"
            hint="Only seen by RiveFlow Trust & Safety if follow-up is needed — never shared with the organiser."
          >
            <input
              type="text"
              value={reporterContact}
              onChange={(e) => setReporterContact(e.target.value)}
              maxLength={120}
              placeholder="you@example.com or 080..."
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
            />
          </Field>
        </form>
      )}
    </ResponsiveSheet>
  );
}
