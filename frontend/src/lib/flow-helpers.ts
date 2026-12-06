import { RIVEFLOW_IMAGES, type RiveFlowImageKey } from './images';

export const CATEGORY_COVER_KEY: Record<string, RiveFlowImageKey> = {
  SCHOOL: 'i5CoverSchool',
  MEDICAL: 'i6CoverMedical',
  RENT_BILLS: 'i7CoverRent',
  EVENT: 'i8CoverEvent',
  COMMUNITY: 'i9CoverCommunity',
  FAMILY: 'i10CoverFamily',
  GROUP_PURCHASE: 'i11CoverGroupPurchase',
  EMERGENCY: 'i12CoverOther',
  OTHER: 'i12CoverOther',
};

export function getCategoryCover(category: string) {
  return RIVEFLOW_IMAGES[CATEGORY_COVER_KEY[category] ?? 'i12CoverOther'];
}

export function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
