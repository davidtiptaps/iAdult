import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { v7 as uuidv7 } from 'uuid';
import { formatHlc } from '@iadult/shared';
import { harness, setupOwner, type Client, type Harness } from '../helpers.js';

const hlc = (ms: number, counter = 0) => formatHlc({ ms, counter, node: 'dev1' });

describe('sync push and pull', () => {
  let h: Harness;
  let c: Client;
  beforeEach(async () => {
    h = harness();
    c = await setupOwner(h);
  });
  afterEach(() => h.app.close());

  const push = (mutations: unknown[]) => c.post('/sync/push', { mutations });

  it('creates an item from a mutation and replays safely', async () => {
    const itemId = uuidv7();
    const m = { mutationId: uuidv7(), op: 'create', itemId, hlc: hlc(1000), fields: { type: 'reminder', title: 'Oil' } };
    const first = await push([m]);
    expect(first.statusCode).toBe(200);
    expect(first.json().results).toEqual([{ mutationId: m.mutationId, status: 'accepted' }]);
    const again = await push([m]);
    expect(again.json().results[0].status).toBe('accepted');
    const list = (await c.api('/items')).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: itemId, title: 'Oil' });
  });

  it('resolves conflicts per field, newest clock wins regardless of arrival order', async () => {
    const itemId = uuidv7();
    await push([{ mutationId: uuidv7(), op: 'create', itemId, hlc: hlc(1000), fields: { type: 'x', title: 'A', notes: 'n0' } }]);
    // Device 2 edited the title later; device 1's older title edit arrives afterwards.
    await push([{ mutationId: uuidv7(), op: 'update', itemId, hlc: hlc(3000), fields: { title: 'newer' } }]);
    await push([{ mutationId: uuidv7(), op: 'update', itemId, hlc: hlc(2000), fields: { title: 'older', notes: 'n1' } }]);
    const item = (await c.api(`/items/${itemId}`)).json();
    expect(item.title).toBe('newer');
    expect(item.notes).toBe('n1'); // a different field still merges
  });

  it('rejects an update to an unknown item and accepts a repeated delete', async () => {
    const bad = await push([{ mutationId: uuidv7(), op: 'update', itemId: uuidv7(), hlc: hlc(1), fields: { title: 'x' } }]);
    expect(bad.json().results[0]).toMatchObject({ status: 'rejected', reason: 'not_found' });
    const itemId = uuidv7();
    await push([{ mutationId: uuidv7(), op: 'create', itemId, hlc: hlc(1), fields: { type: 'x', title: 'T' } }]);
    const del = () => push([{ mutationId: uuidv7(), op: 'delete', itemId, hlc: hlc(2) }]);
    expect((await del()).json().results[0].status).toBe('accepted');
    expect((await del()).json().results[0].status).toBe('accepted');
  });

  it('pull returns changes (with deletions) and a cursor', async () => {
    const itemId = uuidv7();
    await push([{ mutationId: uuidv7(), op: 'create', itemId, hlc: hlc(1), fields: { type: 'x', title: 'T' } }]);
    const pull1 = (await c.api('/sync/pull')).json();
    expect(pull1.items.map((i: { id: string }) => i.id)).toContain(itemId);
    expect(typeof pull1.cursor).toBe('string');
    h.clock.advance(60_000);
    await push([{ mutationId: uuidv7(), op: 'delete', itemId, hlc: hlc(2) }]);
    const pull2 = (await c.api(`/sync/pull?since=${encodeURIComponent(pull1.cursor)}`)).json();
    expect(pull2.items).toHaveLength(1);
    expect(pull2.items[0].deletedAt).not.toBeNull();
  });
});
