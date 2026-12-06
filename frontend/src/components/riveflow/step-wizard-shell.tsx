'use client';

import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface StepWizardShellProps {
  step: number;
  totalSteps: number;
  stepTitle: string;
  saveStatus?: string;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  children: ReactNode;
}

export function StepWizardShell({
  step,
  totalSteps,
  stepTitle,
  saveStatus = 'Draft saved',
  onBack,
  onNext,
  nextLabel = 'Next',
  nextDisabled = false,
  nextLoading = false,
  children,
}: StepWizardShellProps) {
  const progressPct = Math.round((step / totalSteps) * 100);

  return (
    <div className="mx-auto flex min-h-screen max-w-[640px] flex-col bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 px-4 py-3.5 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-river-700 tabular-nums">
              Step {step} of {totalSteps}
            </p>
            <h1 className="text-lg font-semibold text-ink-950">{stepTitle}</h1>
          </div>
          <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-ink-600">
            {saveStatus}
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            style={{ transform: `scaleX(${progressPct / 100})` }}
            className="h-full w-full origin-left rounded-full bg-river-700 transition-transform duration-300"
          />
        </div>
      </header>

      <main className="flex-1 px-4 py-6">{children}</main>

      <footer className="sticky bottom-0 z-20 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          {onBack ? (
            <Button type="button" variant="secondary" onClick={onBack}>
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
          ) : (
            <div />
          )}
          {onNext && (
            <Button
              type="button"
              onClick={onNext}
              disabled={nextDisabled}
              loading={nextLoading}
              className="min-w-36"
            >
              {nextLabel}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
