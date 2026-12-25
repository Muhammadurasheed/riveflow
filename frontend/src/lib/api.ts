import type { paths } from "@/lib/api/schema";
import { firebaseAuth } from "@/lib/firebase";

type Path = keyof paths & string;
type Method = "GET" | "POST" | "PATCH" | "DELETE";
type RequestOptions = {
  method?: Method;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  auth?: boolean;
  bypassCache?: boolean;
};

const GET_CACHE_TTL_MS = 30_000;
const getCache = new Map<string, { data: unknown; expiresAt: number }>();
const inFlightGets = new Map<string, Promise<unknown>>();

function cacheKeyFor(url: URL, authHeader: string | null): string {
  return `${url.toString()}::${authHeader ? "auth" : "anon"}`;
}

export function invalidateApiCache(prefix?: string) {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.includes(prefix)) getCache.delete(key);
  }
}

function isConstrainedDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData) return true;
  if (conn?.effectiveType === "2g" || conn?.effectiveType === "slow-2g") return true;
  return false;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: Path | string,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method || "GET";
  const url = new URL(path, process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000");
  Object.entries(options.query || {}).forEach(([key, value]) => {
    if (value !== undefined) url.searchParams.set(key, String(value));
  });

  const headers = new Headers(options.headers);
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const wantsAuth = options.auth !== false && Boolean(firebaseAuth?.currentUser);
  if (wantsAuth && firebaseAuth?.currentUser) {
    headers.set("Authorization", `Bearer ${await firebaseAuth.currentUser.getIdToken()}`);
  }

  const key = cacheKeyFor(url, wantsAuth ? "1" : null);

  if (method === "GET" && !options.bypassCache) {
    const cached = getCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existing = inFlightGets.get(key);
    if (existing) {
      return existing as Promise<T>;
    }
  } else if (method !== "GET") {
    invalidateApiCache();
  }

  const exec = (async (): Promise<T> => {
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        cache: "no-store",
      });
    } catch {
      throw new ApiError("You seem to be offline. Reconnect and try again.", 0);
    }

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | { message?: string | string[]; error?: string }
        | null;
      const message = Array.isArray(payload?.message)
        ? payload.message.join(". ")
        : payload?.message || payload?.error || "Something did not go through. Try again in a moment.";
      throw new ApiError(message, response.status);
    }

    if (response.status === 204) return undefined as T;
    const responseText = await response.text();
    if (!responseText) return undefined as T;
    if (!response.headers.get("content-type")?.includes("application/json")) return undefined as T;
    try {
      const parsed = JSON.parse(responseText) as T;
      if (method === "GET") {
        getCache.set(key, { data: parsed, expiresAt: Date.now() + GET_CACHE_TTL_MS });
      }
      return parsed;
    } catch {
      throw new ApiError("The server returned an unreadable response. Try again in a moment.", response.status);
    }
  })();

  if (method === "GET" && !options.bypassCache) {
    inFlightGets.set(key, exec);
    try {
      return await exec;
    } finally {
      inFlightGets.delete(key);
    }
  }

  return exec;
}

export const api = {
  get: <T>(path: Path | string, query?: RequestOptions["query"], options?: Omit<RequestOptions, "method" | "query">) =>
    apiRequest<T>(path, { ...options, query }),
  prefetch: (path: Path | string) => {
    if (isConstrainedDevice()) return;
    void apiRequest(path).catch(() => undefined);
  },
  post: <T>(path: Path | string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: Path | string, body: unknown) =>
    apiRequest<T>(path, { method: "PATCH", body }),
  delete: <T>(path: Path | string) => apiRequest<T>(path, { method: "DELETE" }),
};

export type ApiPaths = Path;
