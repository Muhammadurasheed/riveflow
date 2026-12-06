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
  title = 'Something slipped. Your money is safe.',
  message = 'We hit a temporary hiccup loading this view. Please try again in a moment.',
  referenceId,
  onRetry,
}: ErrorBoundaryViewProps) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center rounded-[20px] border border-line bg-surface p-8 text-center shadow-[var(--shadow-2)]">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-river-100 text-river-700">
        <ShieldAlert className="h-6 w-6" strokeWidth={1.75} />
      </div>
      <h2 className="mt-4 font-display text-2xl font-semibold text-ink-950">{title}</h2>
      <p className="mt-2 text-sm text-ink-600">{message}</p>
      {referenceId && (
        <p className="mt-3 rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-ink-600 tabular-nums">
          Report ID: {referenceId}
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
