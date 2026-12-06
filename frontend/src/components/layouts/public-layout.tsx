import type { ReactNode } from 'react';
import { RiveWordmark } from '@/components/riveflow/rive-brand';

interface PublicLayoutProps {
  rightSlot?: ReactNode;
  children: ReactNode;
}

/**
 * Strict 640px reading column across every viewport (DESIGN.md §1 / Blueprint §3.4).
 */
export function PublicLayout({ rightSlot, children }: PublicLayoutProps) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[640px] items-center justify-between px-4 py-1.5">
          <RiveWordmark />
          <div className="flex items-center gap-2">{rightSlot}</div>
        </div>
      </header>
      <main className="mx-auto max-w-[640px] px-4 py-6">{children}</main>
    </div>
  );
}
