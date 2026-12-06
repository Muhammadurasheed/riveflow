'use client';

import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Printer,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { FlowVessel } from '@/components/riveflow/flow-vessel';
import { QRBlock } from '@/components/riveflow/qr-block';
import { ReceiptCard } from '@/components/riveflow/receipt-card';
import { ShareButton } from '@/components/riveflow/share-button';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatShortDate } from '@/lib/flow-helpers';
import { clearPendingContribution } from '@/lib/kora-client';
import type { SupportedCurrency } from '@/lib/money';

type StatusDto = components['schemas']['PublicContributionStatusDto'];
type PublicFlowDto = components['schemas']['PublicFlowDto'];

interface PaymentTakeoverProps {
  reference: string;
  flow: PublicFlowDto;
  onConfirmed: () => Promise<void> | void;
  onDismiss: () => void;
}

export function PaymentTakeover({
  reference,
  flow,
  onConfirmed,
  onDismiss,
}: PaymentTakeoverProps) {
  const [statusData, setStatusData] = useState<StatusDto | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [checking, setChecking] = useState(true);
  const [timedOut, setTimedOut] = useState(false);

  const pollOnce = useCallback(async () => {
    try {
      setChecking(true);
      const res = await apiClient.GET('/public/contributions/{reference}', {
        params: { path: { reference } },
      });
      if (res.data) {
        setStatusData(res.data);
        if (res.data.status === 'SUCCESS') {
          clearPendingContribution(flow.slug);
          await onConfirmed();
        } else if (
          res.data.status === 'FAILED' ||
          res.data.status === 'ABANDONED'
        ) {
          clearPendingContribution(flow.slug);
        }
      }
    } finally {
      setChecking(false);
    }
  }, [reference, flow.slug, onConfirmed]);

  useEffect(() => {
    void pollOnce();
  }, [pollOnce]);

  useEffect(() => {
    if (
      statusData?.status === 'SUCCESS' ||
      statusData?.status === 'FAILED' ||
      statusData?.status === 'ABANDONED'
    ) {
      return;
    }

    const startTime = Date.now();
    const timer = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startTime) / 1000);
      setElapsedSec(secs);
      if (secs >= 90) {
        setTimedOut(true);
        window.clearInterval(timer);
        return;
      }
      void pollOnce();
    }, 2500);

    return () => window.clearInterval(timer);
  }, [statusData?.status, pollOnce]);

  const currency = (flow.currency as SupportedCurrency) || 'NGN';
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://riveflow.live';
  const receiptCode = statusData?.receiptCode ?? reference;
  const verifyUrl = `${origin}/verify/${encodeURIComponent(receiptCode)}`;

  if (statusData?.status === 'SUCCESS') {
    const newTotalMinor = flow.raisedKobo;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Payment confirmed"
        className="fixed inset-0 z-50 overflow-y-auto bg-paper/98 px-4 py-8 backdrop-blur-md"
      >
        <div className="mx-auto max-w-[560px] space-y-6">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success/12 px-3 py-1 text-xs font-semibold text-success">
              <CheckCircle2 className="h-4 w-4" />
              Payment confirmed
            </span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Back to Flow"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface text-ink-600 hover:bg-surface-2 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="text-center">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">
              Thank you for contributing.
            </h2>
            <p className="mt-2 text-sm text-ink-600">
              Your contribution is verified on the immutable RiveFlow ledger.
            </p>
          </div>

          <FlowVessel
            raisedMinor={newTotalMinor}
            targetMinor={flow.targetKobo ?? null}
            currency={currency}
          />

          <ReceiptCard
            receiptCode={receiptCode}
            reference={statusData.reference}
            flowTitle={flow.title}
            amountMinor={statusData.amountKobo}
            currency={currency}
            paidAtLabel={formatShortDate(statusData.paidAt)}
            verifyUrl={verifyUrl}
          />

          <div className="flex flex-col items-center gap-3 rounded-[20px] border border-line bg-surface p-5">
            <QRBlock
              value={verifyUrl}
              size={140}
              fileName={`riveflow-receipt-${receiptCode}`}
              label="Save or download QR receipt"
            />
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                Save PDF / Print
              </Button>
              <ShareButton
                url={`${origin}/f/${encodeURIComponent(flow.slug)}?s=link`}
                title={flow.title}
                text={`I just contributed to ${flow.title} on RiveFlow.`}
                label="Share Flow"
              />
              <Link
                href={`/r/${encodeURIComponent(receiptCode)}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-xs font-medium text-ink-950 hover:bg-surface-2"
              >
                Full receipt
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            onClick={onDismiss}
          >
            Back to {flow.title}
          </Button>
        </div>
      </div>
    );
  }

  if (statusData?.status === 'FAILED' || statusData?.status === 'ABANDONED') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Payment incomplete"
        className="fixed inset-0 z-50 flex items-center justify-center bg-paper/95 px-4"
      >
        <div className="w-full max-w-[440px] space-y-5 rounded-[24px] border border-line bg-surface p-6 text-center shadow-[var(--shadow-3)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger/12 text-danger">
            <XCircle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold text-ink-950">
              Payment did not complete
            </h2>
            <p className="mt-2 text-sm text-ink-600">
              No funds were added to {flow.title} for reference{' '}
              <span className="font-medium text-ink-950 tabular-nums">
                {reference}
              </span>
              . You can safely close and try again.
            </p>
          </div>
          <Button type="button" variant="primary" className="w-full" onClick={onDismiss}>
            Return to Flow
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirming payment"
      className="fixed inset-0 z-50 flex items-center justify-center bg-paper/95 px-4"
    >
      <div className="w-full max-w-[440px] space-y-5 rounded-[24px] border border-line bg-surface p-6 text-center shadow-[var(--shadow-3)]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-river-100 text-river-700">
          {checking ? (
            <RefreshCw className="h-6 w-6 animate-spin" />
          ) : (
            <Clock className="h-6 w-6" />
          )}
        </div>
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink-950">
            Confirming with your bank…
          </h2>
          <p className="mt-2 text-sm text-ink-600">
            Reference{' '}
            <span className="font-medium text-ink-950 tabular-nums">{reference}</span>
            . Bank transfers usually settle in a few seconds.
          </p>
          {timedOut ? (
            <p className="mt-3 rounded-xl bg-sun/12 p-3 text-xs text-ink-950">
              Still waiting on confirmation from Kora. Even if you close this tab, our
              reconciler will email your receipt automatically once confirmed.
            </p>
          ) : (
            <p className="mt-2 text-xs text-ink-400 tabular-nums">
              Checking live confirmation ({elapsedSec}s / 90s)…
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="primary"
            onClick={() => void pollOnce()}
            disabled={checking}
          >
            <RefreshCw className={checking ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            Check status now
          </Button>
          <Button type="button" variant="secondary" onClick={onDismiss}>
            Continue in background
          </Button>
        </div>
      </div>
    </div>
  );
}
