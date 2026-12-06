'use client';

import { Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

interface ShareButtonProps {
  title: string;
  text: string;
  url: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  label?: string;
  className?: string;
}

export function ShareButton({
  title,
  text,
  url,
  variant = 'secondary',
  label = 'Share',
  className,
}: ShareButtonProps) {
  const { showToast } = useToast();

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch {
        // user cancelled share sheet
      }
    }
    await navigator.clipboard.writeText(url);
    showToast('Flow link copied');
  };

  return (
    <Button type="button" variant={variant} onClick={() => void handleShare()} className={className}>
      <Share2 className="h-4 w-4" strokeWidth={1.75} />
      {label}
    </Button>
  );
}
