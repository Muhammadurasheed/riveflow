import Link from 'next/link';
import { cn } from '@/lib/utils';

export function RiveWordmark({ className, href = '/' }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex min-h-12 items-center gap-2.5 text-ink-950 focus-visible:outline-2 focus-visible:outline-river-500 rounded-lg',
        className,
      )}
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-river-700"
      >
        <rect width="28" height="28" rx="9" fill="currentColor" fillOpacity="0.12" />
        <path
          d="M7 10.5C9.5 10.5 10.5 7.5 14 7.5C17.5 7.5 18.5 10.5 21 10.5M7 15C9.5 15 10.5 12 14 12C17.5 12 18.5 15 21 15M8.5 18.5C10.3 19.7 12.1 20.5 14 20.5C15.9 20.5 17.7 19.7 19.5 18.5"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-lg font-bold tracking-tight">RiveFlow</span>
    </Link>
  );
}
