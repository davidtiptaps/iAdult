import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';
import type { Household, Me, Person } from './types';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async (): Promise<Me | null> => {
      try {
        return await api<Me>('GET', '/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    retry: false,
    staleTime: 30_000,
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
