'use client';

import {
  ArrowUpRight,
  LayoutGrid,
  LogOut,
  Plus,
  ShieldCheck,
  ShieldEllipsis,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { RiveWordmark } from '@/components/riveflow/rive-brand';
import { cn } from '@/lib/utils';

const BASE_NAV_ITEMS = [
  { href: '/app', label: 'Flows', Icon: LayoutGrid },
  { href: '/app/new', label: 'New Flow', Icon: Plus },
  { href: '/app/payouts', label: 'Payouts', Icon: ArrowUpRight },
  { href: '/app/verify', label: 'Verification', Icon: ShieldCheck },
  { href: '/app/account', label: 'Account', Icon: User },
] as const;

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { firebaseUser, profile, logout } = useAuth();

  const isAdmin = profile?.role === 'ADMIN';
  const navItems = isAdmin
    ? [
        ...BASE_NAV_ITEMS,
        { href: '/admin', label: 'Admin Ops', Icon: ShieldEllipsis },
      ]
    : BASE_NAV_ITEMS;

  const isActive = (href: string) => {
    if (href === '/app') {
      return pathname === '/app' || pathname.startsWith('/app/f/');
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const displayName = profile?.displayName ?? firebaseUser?.displayName ?? 'Organiser';
  const email = profile?.email ?? firebaseUser?.email ?? '';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-paper md:flex">
      {/* Desktop Left Workspace Rail */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-line md:bg-surface md:px-4 md:py-5">
        <div className="px-1">
          <RiveWordmark href="/app" />
        </div>

        <nav aria-label="Organiser navigation" className="mt-7 flex flex-1 flex-col gap-1">
          {navItems.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-river-100/80 text-river-700 font-semibold'
                    : 'text-ink-600 hover:bg-surface-2 hover:text-ink-950',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 border-t border-line pt-4">
          <div className="rounded-xl bg-surface-2/75 px-3 py-2.5">
            <p className="truncate text-xs font-semibold text-ink-950">{displayName}</p>
            {email && <p className="truncate text-[11px] text-ink-600">{email}</p>}
          </div>
          <button
            type="button"
            onClick={() => void logout().then(() => router.push('/'))}
            className="mt-2 flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-ink-600 transition-colors hover:bg-surface-2 hover:text-ink-950"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="min-w-0 flex-1 pb-24 md:pb-10">
        <header className="sticky top-0 z-20 flex w-full items-center justify-between border-b border-line bg-surface/92 px-4 py-2 backdrop-blur-md md:hidden">
          <RiveWordmark href="/app" />
          <Link
            href="/app/new"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-river-700 px-3.5 text-xs font-semibold text-white dark:text-[#071317]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>New Flow</span>
          </Link>
        </header>

        <main className="mx-auto max-w-[1120px] px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile organiser navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {BASE_NAV_ITEMS.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex min-h-12 min-w-12 flex-col items-center justify-center gap-0.5 px-1.5 py-1 text-[10px] font-medium',
                active ? 'text-river-700 font-semibold' : 'text-ink-600',
              )}
            >
              <Icon className="h-4.5 w-4.5" strokeWidth={1.75} />
              <span>{label === 'Verification' ? 'Verify' : label === 'New Flow' ? 'New' : label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
