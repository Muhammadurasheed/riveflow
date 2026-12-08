import createClient from 'openapi-fetch';
import type { paths } from './schema';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'
)
  .trim()
  .replace(/\/+$/, '');

export const apiClient = createClient<paths>({
  baseUrl: API_BASE_URL,
});

export function createAuthedClient(idToken: string) {
  return createClient<paths>({
    baseUrl: API_BASE_URL,
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
}

export function extractApiError(err: unknown, fallback = 'Unable to complete this request. Please try again.'): string {
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.message === 'string' && rec.message.trim().length > 0) {
      return rec.message;
    }
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

/**
 * Unwraps openapi-fetch responses safely even when Swagger omits 4xx schemas.
 */
export async function unwrapApi<T>(res: {
  data?: T;
  error?: unknown;
  response: Response;
}): Promise<T> {
  if (res.response.ok && res.data !== undefined) {
    return res.data;
  }
  if (res.error && typeof res.error === 'object') {
    throw new Error(extractApiError(res.error));
  }
  const body = await res.response.clone().json().catch(() => null);
  throw new Error(extractApiError(body, `Request failed (${res.response.status})`));
}
