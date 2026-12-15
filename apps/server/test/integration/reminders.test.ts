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
