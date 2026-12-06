import { randomBytes } from 'crypto';

const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Builds an unguessable slug: `<kebab-prefix>-<8-char-random>` (§4 Phase 2A).
 */
export function generateFlowSlug(title: string): string {
  const prefix = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 28)
    .replace(/-+$/, '');

  const safePrefix = prefix.length > 0 ? prefix : 'flow';
  const bytes = randomBytes(8);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  }
  return `${safePrefix}-${suffix}`;
}
