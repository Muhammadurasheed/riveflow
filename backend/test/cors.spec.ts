import { describe, expect, it } from 'vitest';
import { buildAllowedOrigins } from '../src/common/cors';

describe('buildAllowedOrigins', () => {
  it('defaults to localhost:3000 when no env vars are provided', () => {
    expect(buildAllowedOrigins(undefined, undefined)).toEqual(['http://localhost:3000']);
    expect(buildAllowedOrigins('   ', '')).toEqual(['http://localhost:3000']);
  });

  it('automatically expands apex and www. siblings for production domains', () => {
    expect(buildAllowedOrigins('https://riveflow.live/', undefined)).toEqual([
      'https://riveflow.live',
      'https://www.riveflow.live',
    ]);

    expect(buildAllowedOrigins('https://www.riveflow.live', undefined)).toEqual([
      'https://www.riveflow.live',
      'https://riveflow.live',
    ]);
  });

  it('supports comma-separated origins and merges PUBLIC_APP_URL without duplicates', () => {
    expect(
      buildAllowedOrigins(
        'https://riveflow.live, https://preview.riveflow.live/',
        'https://www.riveflow.live',
      ),
    ).toEqual([
      'https://riveflow.live',
      'https://www.riveflow.live',
      'https://preview.riveflow.live',
    ]);
  });

  it('does not add www. to localhost', () => {
    expect(buildAllowedOrigins('http://localhost:3000', undefined)).toEqual([
      'http://localhost:3000',
    ]);
  });
});
