import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { harness, setupOwner, type Client, type Harness } from '../helpers.js';

describe('items CRUD (signed in as the Owner)', () => {
  let h: Harness;
  let c: Client;
  beforeEach(async () => {
    h = harness();
    c = await setupOwner(h);
  });
  afterEach(() => h.app.close());

  const create = (body: Record<string, unknown>) => c.post('/items', body);

  it('requires sign-in', async () => {
    const anon = new (c.constructor as typeof Client)(h.app);
    expect((await anon.api('/items')).statusCode).toBe(401);
  });

  it('creates, reads, updates and soft-deletes an item', async () => {
    const res = await create({ type: 'vehicle', title: 'Car', tags: ['a'] });
    expect(res.statusCode).toBe(201);
    const item = res.json();
    expect(item.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(item.version).toBe(1);
    expect(item).toMatchObject({ visibility: 'household', ownerId: expect.any(String) });

    const got = await c.api(`/items/${item.id}`);
    expect(got.statusCode).toBe(200);
    expect(got.json().title).toBe('Car');

    const patched = await c.patch(`/items/${item.id}`, { title: 'Truck', pinned: true });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ title: 'Truck', pinned: true, version: 2 });

    expect((await c.del(`/items/${item.id}`)).statusCode).toBe(204);
    expect((await c.api(`/items/${item.id}`)).statusCode).toBe(404);
    expect((await c.api('/items')).json()).toEqual([]);
    expect((await c.del(`/items/${item.id}`)).statusCode).toBe(404);
  });

  it('stamps timestamps from the injected clock', async () => {
    const res = await create({ type: 'x', title: 'T' });
    const t0 = h.clock.now().toISOString();
    expect(res.json()).toMatchObject({ createdAt: t0, updatedAt: t0 });
    h.clock.advance(3_600_000);
    const patched = await c.patch(`/items/${res.json().id}`, { title: 'U' });
    expect(patched.json()).toMatchObject({ createdAt: t0, updatedAt: h.clock.now().toISOString() });
  });

  it('filters by type, tag and status', async () => {
    await create({ type: 'vehicle', title: 'A', tags: ['x'], status: 'active' });
    await create({ type: 'document', title: 'B', tags: ['y'], status: 'done' });
    const titles = async (qs: string) =>
      (await c.api(`/items?${qs}`)).json().map((i: { title: string }) => i.title);
    expect(await titles('type=vehicle')).toEqual(['A']);
    expect(await titles('tag=y')).toEqual(['B']);
    expect(await titles('status=active')).toEqual(['A']);
    expect(await titles('type=vehicle&tag=y')).toEqual([]);
  });

  it('returns 400 on bad input', async () => {
    expect((await create({ type: 'x' })).statusCode).toBe(400);
    expect((await c.api('/items/not-an-id')).statusCode).toBe(400);
    const ok = (await create({ type: 'x', title: 'T' })).json();
    expect((await c.patch(`/items/${ok.id}`, { title: '' })).statusCode).toBe(400);
  });

  it('returns 404 for a missing item', async () => {
    const id = '01900000-0000-7000-8000-0000000000ff';
    expect((await c.api(`/items/${id}`)).statusCode).toBe(404);
    expect((await c.patch(`/items/${id}`, { title: 'x' })).statusCode).toBe(404);
  });
});
