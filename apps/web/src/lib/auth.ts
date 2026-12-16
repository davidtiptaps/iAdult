import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';
import type { Household, Me, Person } from './types';

const ME_CACHE = 'iadult.me';

function cachedMe(): Me | null {
  try {
    const raw = localStorage.getItem(ME_CACHE);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

let lastMeFailed = false;

export function useMe() {
  return useQuery({
    // Show the remembered profile at once; the real answer is fetched in the background.
    initialData: cachedMe() ?? undefined,
    initialDataUpdatedAt: 0,
    queryKey: ['me'],
    queryFn: async (): Promise<Me | null> => {
      try {
        const me = await api<Me>('GET', '/me');
        localStorage.setItem(ME_CACHE, JSON.stringify(me));
        lastMeFailed = false;
        return me;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          localStorage.removeItem(ME_CACHE);
          return null;
        }
        // Server unreachable: no network, or Tailscale answering 502/503/504 because the laptop server is off.
        // Stay signed in on this phone with the last known profile so the app opens and works offline.
        const cached = cachedMe();
        const unreachable = !(e instanceof ApiError) || e.status >= 500;
        if (unreachable && cached) {
          lastMeFailed = true;
          return cached;
        }
        throw e;
      }
    },
    retry: false,
    staleTime: 30_000,
    // When the server comes back, pick up again without a manual reload.
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: (q) => (q.state.error ? 5_000 : lastMeFailed ? 15_000 : false),
  });
}

export function useSetupStatus() {
  return useQuery({
    queryKey: ['setup-status'],
    queryFn: () => api<{ needsSetup: boolean; passkeyOptional: boolean }>('GET', '/setup/status'),
    retry: false,
  });
}

export function usePeople() {
  return useQuery({ queryKey: ['users'], queryFn: () => api<Person[]>('GET', '/users') });
}

export function useHousehold() {
  return useQuery({ queryKey: ['household'], queryFn: () => api<Household>('GET', '/household') });
}

/** Refresh everything that depends on who is signed in. */
export function useResetSession() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}
