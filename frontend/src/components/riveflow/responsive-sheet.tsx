'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Drawer } from 'vaul';
import { cn } from '@/lib/utils';

interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  snapPoints?: (number | string)[];
}

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return desktop;
}

/**
 * Mobile (<768px): vaul auto-height bottom sheet (max 88dvh) so header, body & sticky footer
 * never get clipped off-screen by fixed snap offsets.
 * Desktop (>=768px): 480px right side sheet with sticky footer & Esc/focus trap.
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: ResponsiveSheetProps) {
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[60] bg-ink-950/35 backdrop-blur-[2px]" />
          <Dialog.Content
            className={cn(
              'fixed top-0 right-0 z-[60] flex h-full w-full max-w-[480px] flex-col border-l border-line bg-surface shadow-[var(--shadow-3)] focus:outline-none',
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div>
                <Dialog.Title className="text-lg font-semibold text-ink-950">
                  {title}
                </Dialog.Title>
                {description && (
                  <Dialog.Description className="mt-1 text-sm text-ink-600">
                    {description}
                  </Dialog.Description>
                )}
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close panel"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-ink-600 hover:bg-surface-2 cursor-pointer"
                >
                  <X className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </Dialog.Close>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

            {footer && (
              <div className="border-t border-line bg-surface px-6 py-4">{footer}</div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[60] bg-ink-950/40" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-[60] flex max-h-[88dvh] flex-col rounded-t-[28px] border-t border-line bg-surface shadow-[var(--shadow-3)] focus:outline-none">
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-line" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <Drawer.Title className="text-lg font-semibold text-ink-950">
                {title}
              </Drawer.Title>
              {description && (
                <Drawer.Description className="mt-0.5 text-sm text-ink-600">
                  {description}
                </Drawer.Description>
              )}
            </div>
            <Drawer.Close asChild>
              <button
                type="button"
                aria-label="Close sheet"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-ink-600 hover:bg-surface-2 cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </Drawer.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

          {footer && (
            <div className="border-t border-line bg-surface px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
