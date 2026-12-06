'use client';

import { Home, Palette, PlusCircle, ShieldCheck, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { RiveWordmark } from '@/components/riveflow/rive-brand';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/app', label: 'Flows', Icon: Home },
  { href: '/app/new', label: 'New Flow', Icon: PlusCircle },
  { href: '/app/verify', label: 'Verify', Icon: ShieldCheck },
  { href: '/app/account', label: 'Account', Icon: User },
  { href: '/design', label: 'Design', Icon: Palette },
] as const;

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-paper md:flex">
      {/* Desktop Left Rail */}
      <aside className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:border-r md:border-line md:bg-surface md:px-4 md:py-5">
        <RiveWordmark href="/app" />
        <nav aria-label="Organiser navigation" className="mt-6 flex flex-1 flex-col gap-1.5">
          {NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = pathname === href || (href !== '/app' && pathname.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-river-100 text-river-700 font-semibold'
                    : 'text-ink-600 hover:bg-surface-2 hover:text-ink-950',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main workspace */}
      <div className="flex-1 pb-20 md:pb-8">
        <header className="flex items-center justify-between border-b border-line bg-surface/90 px-4 py-1.5 backdrop-blur-md md:hidden">
          <RiveWordmark href="/app" />
        </header>
        <main className="mx-auto max-w-[1120px] px-4 py-6 sm:px-6">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile organiser navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.slice(0, 4).map(({ href, label, Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex min-h-12 min-w-12 flex-col items-center justify-center gap-0.5 px-2 py-1 text-[11px] font-medium',
                active ? 'text-river-700 font-semibold' : 'text-ink-600',
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
