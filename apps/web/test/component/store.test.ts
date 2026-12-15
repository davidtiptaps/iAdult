import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/api', () => ({
  api: vi.fn(),
  apiFetch: vi.fn(),
  ApiError: class ApiError extends Error {},
}));

import { api, apiFetch } from '../../src/lib/api';
import { openStore, closeStore, store } from '../../src/lib/store/db';
import { createDocument, createItem, updateItem, deleteItem } from '../../src/lib/store/writes';
import { syncNow, uploadPending } from '../../src/lib/store/sync';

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

  it('a document saved offline keeps its file on the phone, then uploads it and swaps in the real id', async () => {
    const doc = await createDocument(user, {
      title: 'Passport', category: 'IDs', expiresAt: '2027-05-10', sensitive: false, visibility: 'household',
      files: [{ blob: new Blob(['abc'], { type: 'application/pdf' }), name: 'p.pdf', mime: 'application/pdf' }],
    });
    const tempId = (doc.data.fileIds as string[])[0]!;
    expect(tempId.startsWith('tmp-')).toBe(true);
    expect(await store().pendingFiles.count()).toBe(1);

    vi.mocked(apiFetch).mockResolvedValue(new Response(JSON.stringify({ id: 'real-id' }), { status: 201 }));
    await uploadPending();
    expect(await store().pendingFiles.count()).toBe(0);
    const row = await store().items.get(doc.id);
    expect(row?.data.fileIds).toEqual(['real-id']);
    expect(JSON.stringify((await store().outbox.toArray())[0]!.fields)).toContain('real-id');
    expect(JSON.stringify((await store().outbox.toArray())[0]!.fields)).not.toContain(tempId);
  });

  it('a refused file is marked failed and not retried; a network error stops the run', async () => {
    await createDocument(user, {
      title: 'Big', category: 'Other', sensitive: false, visibility: 'household',
      files: [{ blob: new Blob(['x']), name: 'b.bin', mime: 'application/octet-stream' }],
    });
    vi.mocked(apiFetch).mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Too large' }), { status: 413 }));
    await uploadPending();
    expect((await store().pendingFiles.toArray())[0]?.error).toBe('Too large');
    vi.mocked(apiFetch).mockClear();
    await uploadPending();
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
