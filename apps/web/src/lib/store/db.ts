import Dexie, { type Table } from 'dexie';
import type { Item, SyncMutation } from '@iadult/shared';

export interface OutboxRow extends SyncMutation {
  seq?: number;
}
export interface PendingFile {
  tempId: string;
  /** Raw bytes (not a Blob): Safari can refuse to store Blob or File objects in IndexedDB. */
  data: ArrayBuffer;
  name: string;
  mime: string;
  sensitive: boolean;
  /** Set when the server refused the file (too large, not allowed); it is not retried. */
  error?: string;
}
/** A document file the person chose to "keep offline": the bytes are saved on this phone. */
export interface OfflineFile {
  fileId: string;
  data: ArrayBuffer;
  mime: string;
}
export interface MetaRow {
  key: string;
  value: unknown;
}

/** Local copy of the household's data. One database per signed-in person, so two people on one phone never mix. */
export class LocalDb extends Dexie {
  items!: Table<Item, string>;
  outbox!: Table<OutboxRow, number>;
  meta!: Table<MetaRow, string>;
  pendingFiles!: Table<PendingFile, string>;
  offlineFiles!: Table<OfflineFile, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      items: 'id, type, updatedAt, deletedAt',
      outbox: '++seq, mutationId, itemId',
      meta: 'key',
    });
    this.version(2).stores({ pendingFiles: 'tempId' });
    this.version(3).stores({ offlineFiles: 'fileId' });
  }
}

let current: { userId: string; db: LocalDb } | null = null;

export function openStore(userId: string): LocalDb {
  if (current?.userId === userId) return current.db;
  current?.db.close();
  current = { userId, db: new LocalDb(`iadult-${userId}`) };
  return current.db;
}

/** The open store, for code that runs after sign-in. */
export function store(): LocalDb {
  if (!current) throw new Error('Local store is not open yet');
  return current.db;
}

export function closeStore(): void {
  current?.db.close();
  current = null;
}

/** A short random id for this install, used as the clock's node name. Stays the same across restarts. */
export function deviceNode(): string {
  let v = localStorage.getItem('iadult.node');
  if (!v) {
    v = Math.random().toString(36).slice(2, 10);
    localStorage.setItem('iadult.node', v);
  }
  return v;
}
