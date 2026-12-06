import { cn } from '@/lib/utils';

interface AvatarInitialsProps {
  name: string;
  anonymous?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function getInitials(name: string, anonymous?: boolean): string {
  if (anonymous) return '•';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AvatarInitials({
  name,
  anonymous = false,
  size = 'md',
  className,
}: AvatarInitialsProps) {
  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-12 w-12 text-base'
        : 'h-10 w-10 text-sm';

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        anonymous ? 'bg-surface-2 text-ink-600' : 'bg-river-100 text-river-700',
        sizeClass,
        className,
      )}
    >
      {getInitials(name, anonymous)}
    </span>
  );
}
