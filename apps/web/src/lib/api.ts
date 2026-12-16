// Keep in step with packages/shared/src/api-version.ts (the web app does not import shared yet).
const API_VERSION = 1;
const API_VERSION_HEADER = 'x-api-version';

/** fetch for the iAdult API: always tells the server which API version this build speaks. */
/** How long a normal API call waits before giving up, so a switched-off server never leaves the app hanging. */
export const API_TIMEOUT_MS = 5000;

export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set(API_VERSION_HEADER, String(API_VERSION));
  return fetch(path, { credentials: 'same-origin', ...init, headers });
}

export interface HealthInfo {
  version: string;
  lastBackupAt: string | null;
  lastBackupBytes: number | null;
  warnings: string[];
}
export async function fetchHealthInfo(): Promise<HealthInfo | null> {
  try {
    const res = await apiFetch('/api/health', { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    return res.ok ? ((await res.json()) as HealthInfo) : null;
  } catch {
    return null;
  }
}

export async function fetchHealth(): Promise<boolean> {
  try {
    const res = await apiFetch('/api/health', { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    return res.ok;
  } catch {
    return false;
  }
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

/** JSON call to /api. Throws ApiError with the server's friendly message. */
export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await apiFetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(method === 'GET' ? API_TIMEOUT_MS : 30_000),
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // not JSON
  }
  if (!res.ok) {
    const j = (json ?? {}) as { message?: string; error?: string };
    throw new ApiError(res.status, j.message ?? `Something went wrong (${res.status}).`, j.error);
  }
  return json as T;
}
