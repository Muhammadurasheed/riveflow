import Image from 'next/image';
import { RIVEFLOW_IMAGES, type RiveFlowImageKey } from '@/lib/images';
import { cn } from '@/lib/utils';
import { Button } from './button';

interface EmptyStateProps {
  imageKey: Extract<
    RiveFlowImageKey,
    | 'e1EmptyFlows'
    | 'e2EmptyContributors'
    | 'e3EmptyPayouts'
    | 'e4EmptyUpdates'
    | 'e5Error404'
    | 'e6Offline'
  >;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  imageKey,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  const asset = RIVEFLOW_IMAGES[imageKey];

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[20px] border border-line bg-surface px-6 py-10 text-center shadow-[var(--shadow-1)]',
        className,
      )}
    >
      <div className="relative h-36 w-48 overflow-hidden rounded-2xl bg-paper">
        <Image
          src={asset.src}
          alt={asset.alt}
          width={asset.width}
          height={asset.height}
          placeholder="blur"
          blurDataURL={asset.blurDataURL}
          className="h-full w-full object-contain"
          sizes="192px"
        />
      </div>
      <h3 className="mt-4 text-lg font-semibold text-ink-950">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-ink-600">{description}</p>
      {actionLabel && onAction && (
        <Button className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
