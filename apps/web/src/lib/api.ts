// Keep in step with packages/shared/src/api-version.ts (the web app does not import shared yet).
const API_VERSION = 1;
const API_VERSION_HEADER = 'x-api-version';

/** fetch for the iAdult API: always tells the server which API version this build speaks. */
export function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set(API_VERSION_HEADER, String(API_VERSION));
  return fetch(path, { ...init, headers });
}

export async function fetchHealth(): Promise<boolean> {
  try {
    const res = await apiFetch('/api/health');
    return res.ok;
  } catch {
    return false;
  }
}
