import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { fixedClock } from '@iadult/shared/testing';
import { buildApp } from '../../src/app.js';

describe('items CRUD', () => {
  let app: FastifyInstance;
  beforeEach(() => {
    app = buildApp({ dbPath: ':memory:' });
  });
  afterEach(() => app.close());

  const create = async (body: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: '/api/items', payload: body });

  it('creates, reads, updates and soft-deletes an item', async () => {
    const res = await create({ type: 'vehicle', title: 'Car', tags: ['a'] });
    expect(res.statusCode).toBe(201);
    const item = res.json();
    expect(item.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(item.version).toBe(1);

    const got = await app.inject({ method: 'GET', url: `/api/items/${item.id}` });
    expect(got.statusCode).toBe(200);
    expect(got.json().title).toBe('Car');

    const patched = await app.inject({
      method: 'PATCH',
      url: `/api/items/${item.id}`,
      payload: { title: 'Truck', pinned: true },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ title: 'Truck', pinned: true, version: 2 });

    const del = await app.inject({ method: 'DELETE', url: `/api/items/${item.id}` });
    expect(del.statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: `/api/items/${item.id}` })).statusCode).toBe(
      404,
    );
    const list = await app.inject({ method: 'GET', url: '/api/items' });
    expect(list.json()).toEqual([]);
    expect((await app.inject({ method: 'DELETE', url: `/api/items/${item.id}` })).statusCode).toBe(
      404,
    );
  });

  it('stamps timestamps from the injected clock', async () => {
    const clock = fixedClock('2026-12-11T10:00:00.000Z');
    const timed = buildApp({ dbPath: ':memory:', clock });
    try {
      const res = await timed.inject({
        method: 'POST',
        url: '/api/items',
        payload: { type: 'x', title: 'T' },
      });
      expect(res.json()).toMatchObject({
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T10:00:00.000Z',
      });
      clock.advance({ hours: 1 });
      const patched = await timed.inject({
        method: 'PATCH',
        url: `/api/items/${res.json().id}`,
        payload: { title: 'U' },
      });
      expect(patched.json()).toMatchObject({
        createdAt: '2026-12-11T10:00:00.000Z',
        updatedAt: '2026-12-11T11:00:00.000Z',
      });
    } finally {
      await timed.close();
    }
  });

  it('filters by type, tag and status', async () => {
    await create({ type: 'vehicle', title: 'A', tags: ['x'], status: 'active' });
    await create({ type: 'document', title: 'B', tags: ['y'], status: 'done' });
    const titles = async (qs: string) =>
      (await app.inject({ method: 'GET', url: `/api/items?${qs}` }))
        .json()
        .map((i: { title: string }) => i.title);
    expect(await titles('type=vehicle')).toEqual(['A']);
    expect(await titles('tag=y')).toEqual(['B']);
    expect(await titles('status=active')).toEqual(['A']);
    expect(await titles('type=vehicle&tag=y')).toEqual([]);
  });

  it('returns 400 on bad input', async () => {
    expect((await create({ type: 'x' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/items/not-an-id' })).statusCode).toBe(400);
    const ok = (await create({ type: 'x', title: 'T' })).json();
    const bad = await app.inject({
      method: 'PATCH',
      url: `/api/items/${ok.id}`,
      payload: { title: '' },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('returns 404 for a missing item', async () => {
    const id = '01900000-0000-7000-8000-0000000000ff';
    expect((await app.inject({ method: 'GET', url: `/api/items/${id}` })).statusCode).toBe(404);
    expect(
      (await app.inject({ method: 'PATCH', url: `/api/items/${id}`, payload: { title: 'x' } }))
        .statusCode,
    ).toBe(404);
  });
});
