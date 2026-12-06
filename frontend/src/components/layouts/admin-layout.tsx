import { Activity, FileSearch, ShieldAlert, Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { RiveWordmark } from '@/components/riveflow/rive-brand';

const ADMIN_LINKS = [
  { href: '/admin', label: 'Payout Queue', Icon: ShieldAlert },
  { href: '/admin#reports', label: 'Reports', Icon: FileSearch },
  { href: '/admin#users', label: 'Trust Tiers', Icon: Users },
  { href: '/admin#webhooks', label: 'Webhook Logs', Icon: Activity },
];

export function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-2">
          <div className="flex items-center gap-3">
            <RiveWordmark href="/admin" />
            <span className="rounded-full bg-river-100 px-2.5 py-0.5 text-xs font-semibold text-river-700">
              Rive Ops
            </span>
          </div>
          <nav aria-label="Admin sections" className="flex flex-wrap items-center gap-2">
            {ADMIN_LINKS.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-600 hover:bg-surface-2 hover:text-ink-950"
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                <span>{label}</span>
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-6 py-8">{children}</main>
    </div>
  );
}
