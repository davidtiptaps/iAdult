import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Item } from '@iadult/shared';
import { store } from './db';
import { getSyncState, onSyncState, type SyncState } from './sync';

/** Items of one type (or all), newest first, hiding deleted ones. Updates live as the local store changes. */
export function useItems(type?: string): Item[] | undefined {
  return useLiveQuery(async () => {
    const all = await store().items.toArray();
    return all
      .filter((i) => !i.deletedAt && (type ? i.type === type : i.type !== 'fielddef'))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [type]);
}

export function useItem(id: string | undefined): Item | null | undefined {
  return useLiveQuery(async () => (id ? ((await store().items.get(id)) ?? null) : null), [id]);
}

export function usePendingCount(): number {
  return useLiveQuery(() => store().outbox.count(), [], 0);
}

export function useSyncState(): SyncState {
  const [s, setS] = useState(getSyncState());
  useEffect(() => onSyncState(setS), []);
  return s;
}
