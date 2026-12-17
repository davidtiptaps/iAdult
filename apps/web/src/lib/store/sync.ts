import type { Item, SyncResult } from '@iadult/shared';
import { api, apiFetch, ApiError } from '../api';
import { store } from './db';

export type SyncState = 'synced' | 'syncing' | 'offline';
type Listener = (s: SyncState) => void;
const listeners = new Set<Listener>();
let state: SyncState = 'synced';
let running: Promise<void> | null = null;

const setState = (s: SyncState) => {
  state = s;
  listeners.forEach((l) => l(s));
};
export const getSyncState = () => state;
export function onSyncState(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

interface PullResponse {
  items: Item[];
  removedIds: string[];
  cursor: string;
}

/**
 * Sends queued changes, then fetches what changed on the server. Safe to call any time and
 * from several places at once: overlapping calls share one run. Never throws; a failed run
 * just leaves the queue for the next try.
 */
export function syncNow(): Promise<void> {
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

async function run(): Promise<void> {
  const db = store();
  setState('syncing');
  try {
    // 0. Upload files saved while offline, so the items that point at them carry real file ids.
    await uploadPending();
    // 1. Push the queue in order.
    for (;;) {
      const batch = await db.outbox.orderBy('seq').limit(50).toArray();
      if (batch.length === 0) break;
      const res = await api<{ results: SyncResult[] }>('POST', '/sync/push', {
        mutations: batch.map((b) => ({ mutationId: b.mutationId, op: b.op, itemId: b.itemId, hlc: b.hlc, fields: b.fields })),
      });
      // Accepted and rejected are both finished: a rejected change is dropped and the pull below restores the server's truth.
      await db.outbox.bulkDelete(batch.map((b) => b.seq!));
      if (res.results.length < batch.length) break;
    }
    // 2. Pull.
    const since = ((await db.meta.get('cursor'))?.value as string | undefined) ?? '';
    const pulled = await api<PullResponse>('GET', `/sync/pull${since ? `?since=${encodeURIComponent(since)}` : ''}`);
    await applyPull(pulled);
    setState('synced');
  } catch (e) {
    // The store was closed mid-run (sign-out, or a quick close and reopen): not a network problem.
    if ((e as { name?: string } | null)?.name === 'DatabaseClosedError') {
      setState('synced');
      // A newer store is open: run again on it once this run has finished.
      setTimeout(() => {
        const next = tryStore();
        if (next && next !== db) void syncNow();
      }, 0);
      return;
    }
    setState(e instanceof ApiError ? 'synced' : 'offline');
  }
}

function tryStore() {
  try {
    return store();
  } catch {
    return null;
  }
}

/** Server rows replace local rows, except fields with a change still waiting in the queue. */
export async function applyPull(p: PullResponse): Promise<void> {
  const db = store();
  await db.transaction('rw', db.items, db.outbox, db.meta, async () => {
    const pending = await db.outbox.toArray();
    for (const server of p.items) {
      let row: Item = server;
      for (const m of pending) {
        if (m.itemId !== server.id) continue;
        if (m.op === 'update' && m.fields) row = { ...row, ...(m.fields as object) } as Item;
        if (m.op === 'delete') row = { ...row, deletedAt: row.deletedAt ?? new Date().toISOString() };
      }
      await db.items.put(row);
    }
    if (p.removedIds.length) await db.items.bulkDelete(p.removedIds);
    await db.meta.put({ key: 'cursor', value: p.cursor });
  });
}

/** Run on app open, when the phone comes back online, when the app returns to the front, and on a slow timer. */
export function startAutoSync(): () => void {
  const go = () => void syncNow();
  const onVisible = () => document.visibilityState === 'visible' && go();
  window.addEventListener('online', go);
  document.addEventListener('visibilitychange', onVisible);
  const timer = window.setInterval(go, 30_000);
  go();
  return () => {
    window.removeEventListener('online', go);
    document.removeEventListener('visibilitychange', onVisible);
    window.clearInterval(timer);
  };
}

/** Rewrites a placeholder file id to the real one in local items and in queued changes. */
export async function replaceTempId(tempId: string, realId: string): Promise<void> {
  const db = store();
  const swap = <T,>(v: T): T => JSON.parse(JSON.stringify(v).split(tempId).join(realId)) as T;
  await db.transaction('rw', db.items, db.outbox, async () => {
    for (const it of await db.items.toArray()) {
      if (JSON.stringify(it.data).includes(tempId) || JSON.stringify(it.custom).includes(tempId)) {
        await db.items.put({ ...it, data: swap(it.data), custom: swap(it.custom) });
      }
    }
    for (const m of await db.outbox.toArray()) {
      if (m.fields && JSON.stringify(m.fields).includes(tempId)) await db.outbox.put({ ...m, fields: swap(m.fields) });
    }
  });
}

/** Sends each waiting file to the server. A network failure stops the run (retried later); a refusal marks that file as failed. */
export async function uploadPending(): Promise<void> {
  const db = store();
  for (const f of await db.pendingFiles.toArray()) {
    if (f.error) continue;
    const res = await apiFetch(`/api/files?name=${encodeURIComponent(f.name)}${f.sensitive ? '&sensitive=1' : ''}`, {
      method: 'POST',
      headers: { 'content-type': f.mime || 'application/octet-stream' },
      body: new Blob([f.data], { type: f.mime }),
    });
    if (res.ok) {
      const { id } = (await res.json()) as { id: string };
      await replaceTempId(f.tempId, id);
      await db.pendingFiles.delete(f.tempId);
    } else if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 426) {
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      await db.pendingFiles.update(f.tempId, { error: body.message ?? `Upload refused (${res.status})` });
    } else {
      throw new ApiError(res.status, 'Upload failed');
    }
  }
}
