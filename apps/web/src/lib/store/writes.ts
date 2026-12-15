import { formatHlc, tickHlc, parseHlc, type HlcState, type Item, type ItemCreate, type ItemUpdate } from '@iadult/shared';
import { v7 as uuidv7 } from 'uuid';
import { store } from './db';

export interface LocalUser {
  id: string;
  householdId: string;
  deviceNode: string;
}

/** Next hybrid logical clock for this device, stored so it never goes backwards. */
async function nextHlc(node: string, nowMs = Date.now()): Promise<string> {
  const db = store();
  const row = await db.meta.get('hlc');
  const prev = (row ? parseHlc(String(row.value)) : null) ?? { ms: 0, counter: 0, node };
  const next: HlcState = tickHlc({ ...prev, node }, nowMs);
  const s = formatHlc(next);
  await db.meta.put({ key: 'hlc', value: s });
  return s;
}

type CreateInput = Omit<ItemCreate, 'id' | 'tags' | 'pinned' | 'data' | 'custom' | 'visibility' | 'sensitive' | 'watcherIds' | 'sharedWith'> &
  Partial<Pick<ItemCreate, 'tags' | 'pinned' | 'data' | 'custom' | 'visibility' | 'sensitive' | 'watcherIds' | 'sharedWith'>>;

/** Saves a new item locally and queues it for the server. Works offline. */
export async function createItem(user: LocalUser, input: CreateInput): Promise<Item> {
  const db = store();
  const nowIso = new Date().toISOString();
  const id = uuidv7();
  const full = {
    notes: null,
    status: null,
    assigneeId: null,
    rotation: null,
    tags: [],
    pinned: false,
    data: {},
    custom: {},
    visibility: 'household' as const,
    sensitive: false,
    watcherIds: [],
    sharedWith: [],
    ...input,
  };
  const item = {
    id,
    householdId: user.householdId,
    userId: user.id,
    ownerId: user.id,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
    archivedAt: null,
    version: 0,
    deviceId: user.deviceNode,
    editedBy: user.id,
    ...full,
  } as Item;
  const hlc = await nextHlc(user.deviceNode);
  await db.transaction('rw', db.items, db.outbox, async () => {
    await db.items.put(item);
    await db.outbox.add({ mutationId: uuidv7(), op: 'create', itemId: id, hlc, fields: full as never });
  });
  return item;
}

/** Changes some fields of an item locally and queues the change. Works offline. */
export async function updateItem(user: LocalUser, id: string, patch: ItemUpdate): Promise<void> {
  const db = store();
  const hlc = await nextHlc(user.deviceNode);
  await db.transaction('rw', db.items, db.outbox, async () => {
    const cur = await db.items.get(id);
    if (!cur) return;
    await db.items.put({ ...cur, ...patch, updatedAt: new Date().toISOString() } as Item);
    await db.outbox.add({ mutationId: uuidv7(), op: 'update', itemId: id, hlc, fields: patch as never });
  });
}

/** Soft delete: hidden everywhere at once, removed on the server when online. */
export async function deleteItem(user: LocalUser, id: string): Promise<void> {
  const db = store();
  const hlc = await nextHlc(user.deviceNode);
  await db.transaction('rw', db.items, db.outbox, async () => {
    const cur = await db.items.get(id);
    if (!cur) return;
    await db.items.put({ ...cur, deletedAt: new Date().toISOString() });
    await db.outbox.add({ mutationId: uuidv7(), op: 'delete', itemId: id, hlc });
  });
}
