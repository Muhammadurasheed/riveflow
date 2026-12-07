'use client';

import { RefreshCw, ShieldAlert } from 'lucide-react';
import { Button } from './button';

interface ErrorBoundaryViewProps {
  title?: string;
  message?: string;
  referenceId?: string;
  onRetry?: () => void;
}

export function ErrorBoundaryView({
  title = 'Unable to load workspace data',
  message = 'We could not reach the RiveFlow server right now. Check your connection or API configuration and try again. Existing balances and drafts remain intact.',
  referenceId,
  onRetry,
}: ErrorBoundaryViewProps) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center rounded-[20px] border border-line bg-surface p-8 text-center shadow-[var(--shadow-2)]">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-river-100 text-river-700">
        <ShieldAlert className="h-6 w-6" strokeWidth={1.75} />
      </div>
      <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-ink-950">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-600">{message}</p>
      {referenceId && (
        <p className="mt-3 rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-ink-600 tabular-nums">
          Reference ID: {referenceId}
        </p>
      )}
      {onRetry && (
        <Button className="mt-6" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Try again
        </Button>
      )}
    </div>
  );
}
