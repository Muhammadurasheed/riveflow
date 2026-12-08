/**
 * Parses comma-separated origin lists and expands apex / www. domain pairs so
 * redirects between https://example.com and https://www.example.com never break CORS.
 */
export function buildAllowedOrigins(
  rawFrontendOrigin?: string,
  rawPublicAppUrl?: string,
): string[] {
  const candidates = [
    ...(rawFrontendOrigin ?? '').split(','),
    ...(rawPublicAppUrl ?? '').split(','),
  ]
    .map((value) => value.trim().replace(/\/+$/, ''))
    .filter((value) => value.length > 0);

  if (candidates.length === 0) {
    candidates.push('http://localhost:3000');
  }

  const origins = new Set<string>();

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      origins.add(parsed.origin);

      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        continue;
      }

      const portSuffix = parsed.port ? `:${parsed.port}` : '';
      if (host.startsWith('www.')) {
        const apex = host.slice(4);
        if (apex.length > 0) {
          origins.add(`${parsed.protocol}//${apex}${portSuffix}`);
        }
      } else if (host.split('.').length === 2) {
        origins.add(`${parsed.protocol}//www.${host}${portSuffix}`);
      }
    } catch {
      origins.add(candidate);
    }
  }

  return Array.from(origins);
}
