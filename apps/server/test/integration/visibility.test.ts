import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { effectiveAssignee, isoWeek } from '../../src/services/assignment.js';
import { inQuietHours } from '../../src/services/notifications.js';
import { runHousekeeping } from '../../src/services/housekeeping.js';
import { harness, inviteAndJoin, me, setupOwner, type Client, type Harness } from '../helpers.js';

let h: Harness;
let owner: Client;
let sam: Client; // adult
let teen: Client; // member
let gran: Client; // viewer
let ids: { owner: string; sam: string; teen: string; gran: string };

beforeEach(async () => {
  h = harness();
  owner = await setupOwner(h);
  sam = await inviteAndJoin(h, owner, 'Sam', 'adult');
  teen = await inviteAndJoin(h, owner, 'Tess', 'member');
  gran = await inviteAndJoin(h, owner, 'Gran', 'viewer');
  ids = { owner: (await me(owner)).id, sam: (await me(sam)).id, teen: (await me(teen)).id, gran: (await me(gran)).id };
});
afterEach(() => h.app.close());

const mk = async (c: Client, body: Record<string, unknown>) => (await c.post('/items', { type: 'home', ...body })).json();
const titles = async (c: Client) => ((await c.api('/items')).json() as Array<{ title: string }>).map((i) => i.title).sort();

describe('visibility rules', () => {
  it('household items are seen by everyone; private ones only by their owner, even the Owner cannot', async () => {
    await mk(sam, { title: 'Shared boiler' });
    const secret = await mk(sam, { title: 'Surprise gift', visibility: 'private' });
    expect(await titles(sam)).toEqual(['Shared boiler', 'Surprise gift']);
    for (const other of [owner, teen, gran]) {
      expect(await titles(other)).toEqual(['Shared boiler']);
      // Private files and items return 404, not 403, so their existence does not leak.
      expect((await other.api(`/items/${secret.id}`)).statusCode).toBe(404);
      expect((await other.patch(`/items/${secret.id}`, { title: 'x' })).statusCode).toBe(404);
      expect((await other.del(`/items/${secret.id}`)).statusCode).toBe(404);
      expect((await other.post(`/items/${secret.id}/complete`)).statusCode).toBe(404);
      expect((await other.api(`/items?type=home&tag=nothing`)).json()).toEqual([]);
    }
    expect((await owner.api('/users/' + ids.sam + '/items')).json().privateCount).toBe(1);
  });

  it('shared with selected people: view or edit level', async () => {
    const it = await mk(sam, {
      title: 'Holiday plan',
      visibility: 'shared',
      sharedWith: [{ userId: ids.teen, level: 'edit' }, { userId: ids.gran, level: 'view' }],
    });
    expect(await titles(teen)).toEqual(['Holiday plan']);
    expect(await titles(gran)).toEqual(['Holiday plan']);
    expect(await titles(owner)).toEqual([]);
    expect((await owner.api(`/items/${it.id}`)).statusCode).toBe(404);
    expect((await teen.patch(`/items/${it.id}`, { notes: 'hi' })).statusCode).toBe(403); // member: not own/assigned
    expect((await gran.patch(`/items/${it.id}`, { notes: 'hi' })).statusCode).toBe(403);
  });

  it('only the owner of an item changes who sees it', async () => {
    const it = await mk(sam, { title: 'Insurance' });
    expect((await owner.patch(`/items/${it.id}`, { visibility: 'private' })).statusCode).toBe(403);
    expect((await sam.patch(`/items/${it.id}`, { visibility: 'private' })).statusCode).toBe(200);
  });

  it('search-like listings and filters never reveal private items', async () => {
    await mk(teen, { title: 'Diary', visibility: 'private', tags: ['personal'] });
    expect((await owner.api('/items?tag=personal')).json()).toEqual([]);
    expect((await owner.api('/items?type=home')).json()).toEqual([]);
  });

  it('sensitive items are hidden from others unless the Owner grants access', async () => {
    const doc = await mk(sam, { title: 'Passport scan', type: 'document', sensitive: true });
    expect(await titles(owner)).toEqual(['Passport scan']); // Owner always may
    expect(await titles(teen)).toEqual([]);
    expect((await owner.patch(`/users/${ids.teen}`, { canSeeSensitive: true })).statusCode).toBe(200);
    expect(await titles(teen)).toEqual(['Passport scan']);
    void doc;
  });

  it('a demoted user keeps seeing their own private item', async () => {
    const mine = await mk(sam, { title: 'My list', visibility: 'private' });
    await owner.patch(`/users/${ids.sam}`, { role: 'viewer' });
    expect((await sam.api(`/items/${mine.id}`)).statusCode).toBe(200);
    expect((await sam.patch(`/items/${mine.id}`, { title: 'x' })).statusCode).toBe(403);
  });
});

describe('sync filtering and tombstones', () => {
  it('only visible rows come back, and losing access produces a tombstone', async () => {
    const it = await mk(sam, { title: 'Joint account' });
    await mk(sam, { title: 'Hidden', visibility: 'private' });
    const before = (await teen.api('/items/changes')).json();
    expect(before.items.map((i: { title: string }) => i.title)).toEqual(['Joint account']);
    h.clock.advance(1000);
    const cursor = h.clock.now().toISOString();
    h.clock.advance(1000);
    expect((await sam.patch(`/items/${it.id}`, { visibility: 'private' })).statusCode).toBe(200);
    const after = (await teen.api(`/items/changes?since=${encodeURIComponent(cursor)}`)).json();
    expect(after.items).toEqual([]);
    expect(after.removedIds).toEqual([it.id]);
    const ownerView = (await owner.api(`/items/changes?since=${encodeURIComponent(cursor)}`)).json();
    expect(ownerView.removedIds).toEqual([it.id]);
    // The author still gets the row.
    expect((await sam.api(`/items/changes?since=${encodeURIComponent(cursor)}`)).json().items).toHaveLength(1);
  });
});

describe('member and viewer limits', () => {
  it('a member edits only own or assigned items and deletes only their own', async () => {
    const shared = await mk(sam, { title: 'Garden' });
    expect((await teen.patch(`/items/${shared.id}`, { title: 'x' })).statusCode).toBe(403);
    const own = await mk(teen, { title: 'Homework' });
    expect((await teen.patch(`/items/${own.id}`, { title: 'Homework 2' })).statusCode).toBe(200);
    expect((await teen.del(`/items/${shared.id}`)).statusCode).toBe(403);
    expect((await teen.del(`/items/${own.id}`)).statusCode).toBe(204);
    // Assigned to them: may edit and complete, still cannot delete.
    const chore = await mk(sam, { title: 'Bins', assigneeId: ids.teen });
    expect((await teen.patch(`/items/${chore.id}`, { notes: 'done early' })).statusCode).toBe(200);
    expect((await teen.post(`/items/${chore.id}/complete`)).json().status).toBe('done');
    expect((await teen.del(`/items/${chore.id}`)).statusCode).toBe(403);
  });
  it('a viewer sees everything shared but changes nothing', async () => {
    const it = await mk(sam, { title: 'Emergency card' });
    expect(await titles(gran)).toEqual(['Emergency card']);
    expect((await gran.post('/items', { type: 'x', title: 'no' })).statusCode).toBe(403);
    expect((await gran.patch(`/items/${it.id}`, { title: 'x' })).statusCode).toBe(403);
    expect((await gran.post(`/items/${it.id}/complete`)).statusCode).toBe(403);
    expect((await gran.del(`/items/${it.id}`)).statusCode).toBe(403);
  });
  it('rejects assigning to someone outside the household', async () => {
    const r = await sam.post('/items', { type: 'x', title: 'T', assigneeId: '01900000-0000-7000-8000-0000000000ff' });
    expect(r.statusCode).toBe(400);
  });
});

describe('assignment and notifications', () => {
  const sub = (name: string) => ({ subscription: { endpoint: `https://push.example/${name}` } });

  it('assigning a chore notifies and pushes the assignee only', async () => {
    await teen.req('PUT', '/api/me/push', sub('teen'));
    await sam.req('PUT', '/api/me/push', sub('sam'));
    await mk(sam, { title: 'Take out bins', assigneeId: ids.teen });
    expect(h.push.sent.map((p) => p.subscription.endpoint)).toEqual(['https://push.example/teen']);
    expect(h.push.sent[0]!.message.title).toBe('Sam assigned you: Take out bins');
    const n = (await teen.api('/me/notifications')).json();
    expect(n.some((x: { kind: string }) => x.kind === 'assigned')).toBe(true);
    expect((await sam.api('/me/notifications')).json().some((x: { kind: string }) => x.kind === 'assigned')).toBe(false);
  });

  it('reassigning notifies both people', async () => {
    const it = await mk(sam, { title: 'Dishes', assigneeId: ids.teen });
    await sam.patch(`/items/${it.id}`, { assigneeId: ids.owner });
    const kinds = async (c: Client) => ((await c.api('/me/notifications')).json() as Array<{ kind: string }>).map((n) => n.kind);
    expect(await kinds(owner)).toContain('assigned');
    expect(await kinds(teen)).toContain('reassigned');
  });

  it('a private title never reaches a person who cannot see the item', async () => {
    const it = await mk(sam, { title: 'Secret plan', visibility: 'private' });
    await sam.patch(`/items/${it.id}`, { assigneeId: ids.teen });
    const n = (await teen.api('/me/notifications')).json();
    expect(JSON.stringify(n)).not.toContain('Secret plan');
  });

  it('respects quiet hours and switched-off categories', async () => {
    await teen.req('PUT', '/api/me/push', sub('teen'));
    await teen.req('PATCH', '/api/me/prefs', { quietHoursStart: '00:00', quietHoursEnd: '23:59' });
    await mk(sam, { title: 'Quiet one', assigneeId: ids.teen });
    expect(h.push.sent).toHaveLength(0);
    expect((await teen.api('/me/notifications')).json().filter((n: { kind: string }) => n.kind === 'assigned')).toHaveLength(1);
    await teen.req('PATCH', '/api/me/prefs', { categories: { assigned: false } });
    await mk(sam, { title: 'Muted', assigneeId: ids.teen });
    expect((await teen.api('/me/notifications')).json().filter((n: { kind: string }) => n.kind === 'assigned')).toHaveLength(1);
    expect((await teen.api('/me/prefs')).json().categories.assigned).toBe(false);
  });

  it('removes a push subscription the push service reports as gone', async () => {
    await teen.req('PUT', '/api/me/push', sub('teen'));
    h.push.gone.add('https://push.example/teen');
    await mk(sam, { title: 'x', assigneeId: ids.teen });
    expect((await teen.api('/me/devices')).json()[0].push).toBe(false);
  });

  it('a deactivated assignee hands open items to the Owner with a notice', async () => {
    const it = await mk(sam, { title: 'Pay water bill', assigneeId: ids.teen });
    await owner.patch(`/users/${ids.teen}`, { status: 'deactivated' });
    expect((await owner.api(`/items/${it.id}`)).json().assigneeId).toBe(ids.owner);
    const n = (await owner.api('/me/notifications')).json();
    expect(n.some((x: { kind: string }) => x.kind === 'handover')).toBe(true);
  });

  it('watchers get an overdue notice, the assignee too, once each', async () => {
    const it = await mk(sam, { title: 'MOT', assigneeId: ids.teen, watcherIds: [ids.owner], data: { dueDate: '2026-12-01' } });
    const r = await runHousekeeping(h.svc);
    expect(r.overdue).toBe(2);
    expect((await runHousekeeping(h.svc)).overdue).toBe(0);
    expect((await owner.api('/me/notifications')).json().some((n: { kind: string; itemId: string }) => n.kind === 'overdue' && n.itemId === it.id)).toBe(true);
  });

  it('escalates to the Owner once an item is overdue by N days, once', async () => {
    const it = await mk(sam, { title: 'Tax return', assigneeId: ids.teen, data: { dueDate: '2026-12-13' } });
    await runHousekeeping(h.svc);
    const kinds = async () => (await owner.api('/me/notifications')).json().filter((n: { kind: string; itemId: string }) => n.itemId === it.id).map((n: { kind: string }) => n.kind);
    expect(await kinds()).not.toContain('escalation');
    h.clock.advance(2 * 86_400_000);
    expect((await runHousekeeping(h.svc)).escalated).toBe(1);
    expect(await kinds()).toContain('escalation');
    expect((await runHousekeeping(h.svc)).escalated).toBe(0);
  });

  it('rotation alternates weekly between the chosen people', async () => {
    const it = await mk(sam, { title: 'Recycling', rotation: { userIds: [ids.sam, ids.teen] } });
    const w1 = (await sam.api(`/items/${it.id}`)).json().assigneeId;
    h.clock.advance(7 * 86_400_000);
    const w2 = (await sam.api(`/items/${it.id}`)).json().assigneeId;
    h.clock.advance(7 * 86_400_000);
    const w3 = (await sam.api(`/items/${it.id}`)).json().assigneeId;
    expect(w1).not.toBe(w2);
    expect(w3).toBe(w1);
    expect([w1, w2].sort()).toEqual([ids.sam, ids.teen].sort());
  });
});

describe('helpers', () => {
  it('quiet hours wrap midnight', () => {
    expect(inQuietHours('22:00', '07:00', '23:30')).toBe(true);
    expect(inQuietHours('22:00', '07:00', '06:59')).toBe(true);
    expect(inQuietHours('22:00', '07:00', '12:00')).toBe(false);
    expect(inQuietHours('09:00', '09:00', '09:00')).toBe(false);
  });
  it('rotation skips inactive people and ISO weeks are stable', () => {
    expect(isoWeek(new Date('2026-12-14T12:00:00Z'))).toBe(51);
    const a = effectiveAssignee(null, { userIds: ['a', 'b'] }, new Date('2026-12-14T12:00:00Z'), (id) => id === 'b');
    expect(a).toBe('b');
    expect(effectiveAssignee('x', null, new Date())).toBe('x');
  });
});

describe('search respects visibility', () => {
  it('private and sensitive items stay out of other people\'s results', async () => {
    await mk(sam, { title: 'Boiler manual' });
    await mk(sam, { title: 'Boiler gift', visibility: 'private' });
    await mk(sam, { title: 'Boiler passport', sensitive: true });
    const found = async (c: Client) => ((await c.api('/search?q=boiler')).json() as Array<{ title: string }>).map((i) => i.title).sort();
    expect(await found(sam)).toEqual(['Boiler gift', 'Boiler manual', 'Boiler passport']);
    expect(await found(teen)).toEqual(['Boiler manual']);
    expect(await found(gran)).toEqual(['Boiler manual']);
    expect(await found(owner)).toEqual(['Boiler manual', 'Boiler passport']);
  });
});
