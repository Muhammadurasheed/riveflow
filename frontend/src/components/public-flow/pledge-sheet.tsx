'use client';

import { AlertCircle, CalendarHeart, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { AmountInput } from '@/components/ui/amount-input';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { apiClient, extractApiError, unwrapApi } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatMoneyText, type SupportedCurrency } from '@/lib/money';

type PublicFlowDto = components['schemas']['PublicFlowDto'];
type PledgeResponseDto = components['schemas']['PledgeResponseDto'];

interface PledgeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flow: PublicFlowDto;
}

function defaultPromisedDate(): string {
  const d = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function PledgeSheet({ open, onOpenChange, flow }: PledgeSheetProps) {
  const currency = (flow.currency as SupportedCurrency) || 'NGN';
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [amountMinor, setAmountMinor] = useState(
    String(flow.suggestedAmounts?.[0] ?? 500_000),
  );
  const [promisedDate, setPromisedDate] = useState(defaultPromisedDate);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedPledge, setSavedPledge] = useState<PledgeResponseDto | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !contact.trim()) {
      setError('Enter your name and WhatsApp phone or email so we can remind you gently.');
      return;
    }
    const amt = BigInt(amountMinor || '0');
    if (amt <= 0n) {
      setError('Enter an amount you plan to contribute.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.POST('/public/flows/{slug}/pledges', {
        params: { path: { slug: flow.slug } },
        body: {
          name: name.trim(),
          contact: contact.trim(),
          amountKobo: amt.toString(),
          promisedFor: new Date(`${promisedDate}T12:00:00.000Z`).toISOString(),
        },
      });
      const created = await unwrapApi(res);
      setSavedPledge(created);
    } catch (err) {
      setError(extractApiError(err, 'Could not record your pledge right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSavedPledge(null);
    setError(null);
    onOpenChange(false);
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(next) => (!next ? resetAndClose() : onOpenChange(true))}
      title="Make a Pledge"
      description="Pledges are shown privately to the organiser and do not raise the live water level until paid."
      footer={
        savedPledge ? (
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
              form="riveflow-pledge-form"
              variant="primary"
              className="w-full"
              loading={submitting}
            >
              <CalendarHeart className="h-4 w-4" />
              Save pledge
            </Button>
          </div>
        )
      }
    >
      {savedPledge ? (
        <div className="space-y-4 rounded-2xl border border-sun/40 bg-sun/12 p-5 text-sm text-ink-950">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-5 w-5 text-sun" />
            Pledge saved for {savedPledge.name}
          </div>
          <p className="text-ink-600 tabular-nums">
            Promised{' '}
            <strong className="text-ink-950">
              {formatMoneyText(savedPledge.amountKobo, currency)}
            </strong>{' '}
            for{' '}
            <strong className="text-ink-950">
              {new Date(savedPledge.promisedFor).toLocaleDateString('en-NG', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </strong>
            . If you shared an email, we will send a friendly reminder on that date.
          </p>
        </div>
      ) : (
        <form id="riveflow-pledge-form" onSubmit={handleSubmit} className="space-y-4">
          <AmountInput
            label="Pledged amount"
            valueMinor={amountMinor}
            onChangeMinor={setAmountMinor}
            currency={currency}
            quickAmountsMinor={
              flow.suggestedAmounts?.length > 0
                ? flow.suggestedAmounts
                : [200_000, 500_000, 1_000_000]
            }
          />

          <Field label="Your name" required>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kemi Adeleke"
              maxLength={80}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
            />
          </Field>

          <Field
            label="Email or WhatsApp number"
            required
            hint="Used only for your gentle pledge reminder and organiser coordination."
          >
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="you@example.com or 08012345678"
              maxLength={120}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
            />
          </Field>

          <Field label="When do you plan to pay?" required>
            <input
              type="date"
              value={promisedDate}
              min={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setPromisedDate(e.target.value)}
              className="min-h-12 w-full rounded-[12px] border border-line bg-surface px-3.5 text-sm text-ink-950 focus:border-river-500 focus:outline-none"
            />
          </Field>
        </form>
      )}
    </ResponsiveSheet>
  );
}
