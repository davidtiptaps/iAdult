import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/api', () => ({
  api: vi.fn(),
  ApiError: class ApiError extends Error {},
}));

import { api } from '../../src/lib/api';
import { openStore, closeStore, store } from '../../src/lib/store/db';
import { createItem, updateItem, deleteItem } from '../../src/lib/store/writes';
import { syncNow } from '../../src/lib/store/sync';

const user = { id: 'u1', householdId: 'h1', deviceNode: 'dev1' };
const mockApi = vi.mocked(api);

describe('local store and sync client', () => {
  beforeEach(() => {
    openStore(`u1-${Math.random()}`);
    mockApi.mockReset();
  });
  afterEach(() => closeStore());

  it('saves offline: the item appears at once and waits in the queue', async () => {
    const item = await createItem(user, { type: 'reminder', title: 'Oil change' });
    expect((await store().items.get(item.id))?.title).toBe('Oil change');
    expect(await store().outbox.count()).toBe(1);
  });

  it('keeps clocks increasing across writes', async () => {
    const item = await createItem(user, { type: 'x', title: 'A' });
    await updateItem(user, item.id, { title: 'B' });
    await updateItem(user, item.id, { title: 'C' });
    const hlcs = (await store().outbox.orderBy('seq').toArray()).map((m) => m.hlc);
    expect([...hlcs].sort()).toEqual(hlcs);
    expect(new Set(hlcs).size).toBe(3);
  });

  it('push then pull empties the queue and stores the cursor', async () => {
    const item = await createItem(user, { type: 'x', title: 'A' });
    mockApi.mockImplementation((method, path) => {
      if (path === '/sync/push') return Promise.resolve({ results: [{ mutationId: 'm', status: 'accepted' }] });
      return Promise.resolve({ items: [{ ...item, version: 1 }], removedIds: [], cursor: 'c1' });
    });
    await syncNow();
    expect(await store().outbox.count()).toBe(0);
    expect((await store().meta.get('cursor'))?.value).toBe('c1');
    expect((await store().items.get(item.id))?.version).toBe(1);
  });

  it('a failed network call keeps the queue for the next try', async () => {
    await createItem(user, { type: 'x', title: 'A' });
    mockApi.mockRejectedValue(new TypeError('offline'));
    await syncNow();
    expect(await store().outbox.count()).toBe(1);
  });

  it('a local edit still waiting is not overwritten by an older server copy', async () => {
    const item = await createItem(user, { type: 'x', title: 'A' });
    mockApi.mockRejectedValueOnce(new TypeError('offline'));
    await syncNow();
    await updateItem(user, item.id, { title: 'Edited offline' });
    mockApi.mockImplementation((_m, path) =>
      path === '/sync/push'
        ? Promise.reject(new TypeError('offline'))
        : Promise.resolve({ items: [], removedIds: [], cursor: 'c' }),
    );
    await syncNow();
    expect((await store().items.get(item.id))?.title).toBe('Edited offline');
  });

  it('delete hides the item locally and queues a delete', async () => {
    const item = await createItem(user, { type: 'x', title: 'A' });
    await deleteItem(user, item.id);
    expect((await store().items.get(item.id))?.deletedAt).not.toBeNull();
    expect((await store().outbox.toArray()).map((m) => m.op)).toEqual(['create', 'delete']);
  });
});
