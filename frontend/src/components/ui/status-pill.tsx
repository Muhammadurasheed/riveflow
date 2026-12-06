import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  PauseCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatusTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'river'
  | 'muted'
  | 'verified';

const TONE_MAP: Record<
  StatusTone,
  { wrapper: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    wrapper: 'bg-success/12 text-success border-success/25',
    Icon: CheckCircle2,
  },
  warning: {
    wrapper: 'bg-sun/15 text-ink-950 dark:text-sun border-sun/30',
    Icon: Clock,
  },
  danger: {
    wrapper: 'bg-danger/12 text-danger border-danger/25',
    Icon: XCircle,
  },
  river: {
    wrapper: 'bg-river-100 text-river-700 border-river-500/25',
    Icon: ShieldCheck,
  },
  muted: {
    wrapper: 'bg-surface-2 text-ink-600 border-line',
    Icon: PauseCircle,
  },
  verified: {
    wrapper: 'bg-river-100 text-river-700 border-river-500/30',
    Icon: Lock,
  },
};

interface StatusPillProps {
  tone: StatusTone;
  label: string;
  iconOverride?: 'alert';
  className?: string;
}

/**
 * Always pairs status color with an icon + clear word label (DESIGN.md §2).
 */
export function StatusPill({ tone, label, iconOverride, className }: StatusPillProps) {
  const { wrapper, Icon } = TONE_MAP[tone];
  const RenderIcon = iconOverride === 'alert' ? AlertTriangle : Icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
        wrapper,
        className,
      )}
    >
      <RenderIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
