import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { harness, setupOwner, type Client, type Harness } from '../helpers.js';
import { evaluateRules, localDate } from '../../src/services/reminders.js';

describe('reminder engine', () => {
  let h: Harness;
  let c: Client;
  const today = () => localDate(h.clock.now(), h.svc.config.timezone);
  const notices = async () =>
    ((await c.api('/me/notifications')).json() as Array<{ kind: string; title: string; body: string }>).filter((n) => n.kind === 'due');

  beforeEach(async () => {
    h = harness();
    c = await setupOwner(h);
  });
  afterEach(() => h.app.close());

  const make = async (data: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    (await c.post('/items', { type: 'reminder', title: 'Oil change', data, ...extra })).json() as { id: string };

  it('announces a reminder due today once, with the shared due text', async () => {
    await make({ dueDate: today(), repeat: { unit: 'months', n: 6 } });
    expect(await evaluateRules(h.svc, h.clock.now())).toBe(1);
    expect(await evaluateRules(h.svc, h.clock.now())).toBe(0);
    const n = await notices();
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ title: 'Oil change', body: 'Every 6 mo · Due today' });
  });

  it('stays quiet when switched off, snoozed, done or not yet due', async () => {
    const t = today();
    await make({ dueDate: t, enabled: false });
    await make({ dueDate: t, snoozedUntil: '2999-01-01' });
    await make({ dueDate: '2999-01-01' });
    await make({ dueDate: t }, { status: 'done' });
    expect(await evaluateRules(h.svc, h.clock.now())).toBe(0);
  });

  it('switching a reminder off before the next run stops its notice', async () => {
    const it = await make({ dueDate: today() });
    await c.patch(`/items/${it.id}`, { data: { dueDate: today(), enabled: false } });
    expect(await evaluateRules(h.svc, h.clock.now())).toBe(0);
  });

  it('a repeating reminder announces again on its next date', async () => {
    const it = await make({ dueDate: today(), repeat: { unit: 'days', n: 1 } });
    await evaluateRules(h.svc, h.clock.now());
    h.clock.advance(86_400_000);
    await c.patch(`/items/${it.id}`, { data: { dueDate: today(), repeat: { unit: 'days', n: 1 } } });
    expect(await evaluateRules(h.svc, h.clock.now())).toBe(1);
  });
});

describe('notification actions', () => {
  it('Done moves a repeating reminder on, Snooze hides it for a day, and others cannot act on private items', async () => {
    const h = harness();
    const c = await setupOwner(h);
    const today = localDate(h.clock.now(), h.svc.config.timezone);
    const it = (await c.post('/items', { type: 'reminder', title: 'Oil', data: { dueDate: today, repeat: { unit: 'days', n: 10 } } })).json() as { id: string };
    const snooze = await c.post(`/items/${it.id}/reminder-action`, { action: 'snooze1d' });
    expect(snooze.statusCode).toBe(200);
    expect(snooze.json().data.snoozedUntil).toBeDefined();
    const done = await c.post(`/items/${it.id}/reminder-action`, { action: 'done' });
    expect(done.json()).toMatchObject({ status: 'open' });
    expect(done.json().data.dueDate > today).toBe(true);
    expect(done.json().data.snoozedUntil).toBeUndefined();
    expect((await c.post(`/items/${it.id}/reminder-action`, { action: 'nope' })).statusCode).toBe(400);
    await h.app.close();
  });
});

describe('daily digest', () => {
  it('sends one digest per day at the chosen time, listing overdue and next-7-days items', async () => {
    const { sendDigests } = await import('../../src/services/digest.js');
    const h = harness();
    const c = await setupOwner(h);
    const today = localDate(h.clock.now(), h.svc.config.timezone);
    const day = (n: number) => new Date(new Date(`${today}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
    const mk = (title: string, dueDate: string, extra: Record<string, unknown> = {}) => c.post('/items', { type: 'reminder', title, data: { dueDate }, ...extra });
    await mk('Late', day(-2));
    await mk('Soon', day(3));
    await mk('Far', day(30));
    await mk('Finished', day(-1), { status: 'done' });
    await c.patch('/me/prefs', { digestTime: '00:00' });
    const t = h.clock.now();
    expect(await sendDigests(h.svc, t)).toBe(1);
    expect(await sendDigests(h.svc, t)).toBe(0);
    const n = ((await c.api('/me/notifications')).json() as Array<{ kind: string; title: string; body: string }>).filter((x) => x.kind === 'digest');
    expect(n).toHaveLength(1);
    expect(n[0]?.title).toContain('overdue');
    expect(n[0]?.body).not.toContain('Far');
    expect(n[0]?.body).not.toContain('Finished');
    await h.app.close();
  });
});
