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
};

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
  const url = new URL(path, process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000");
  Object.entries(options.query || {}).forEach(([key, value]) => {
    if (value !== undefined) url.searchParams.set(key, String(value));
  });

  const headers = new Headers(options.headers);
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.auth !== false && firebaseAuth?.currentUser) {
    headers.set("Authorization", `Bearer ${await firebaseAuth.currentUser.getIdToken()}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || "GET",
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
    return JSON.parse(responseText) as T;
  } catch {
    throw new ApiError("The server returned an unreadable response. Try again in a moment.", response.status);
  }
}

export const api = {
  get: <T>(path: Path | string, query?: RequestOptions["query"], options?: Omit<RequestOptions, "method" | "query">) =>
    apiRequest<T>(path, { ...options, query }),
  post: <T>(path: Path | string, body?: unknown, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: Path | string, body: unknown) =>
    apiRequest<T>(path, { method: "PATCH", body }),
  delete: <T>(path: Path | string) => apiRequest<T>(path, { method: "DELETE" }),
};

export type ApiPaths = Path;
