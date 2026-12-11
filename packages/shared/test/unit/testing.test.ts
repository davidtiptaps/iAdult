import { describe, expect, it } from 'vitest';
import { fixedClock, seededRandom } from '../../src/testing/index.js';
import { systemClock } from '../../src/index.js';

describe('fixedClock', () => {
  it('stays put until advanced or set', () => {
    const c = fixedClock('2026-12-11T10:00:00.000Z');
    expect(c.now().toISOString()).toBe('2026-12-11T10:00:00.000Z');
    expect(c.now().toISOString()).toBe('2026-12-11T10:00:00.000Z');
    c.advance(1500);
    expect(c.now().toISOString()).toBe('2026-12-11T10:00:01.500Z');
    c.advance({ days: 1, hours: 2, minutes: 3 });
    expect(c.now().toISOString()).toBe('2026-12-12T12:03:01.500Z');
    c.set('2027-01-01T00:00:00.000Z');
    expect(c.now().toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('rejects invalid dates', () => {
    expect(() => fixedClock('nope')).toThrow();
  });

  it('returns independent Date copies', () => {
    const c = fixedClock('2026-12-11T10:00:00.000Z');
    c.now().setFullYear(1999);
    expect(c.now().getUTCFullYear()).toBe(2026);
  });
});

describe('seededRandom', () => {
  it('is deterministic per seed', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    expect([a.next(), a.next(), a.uuid()]).toEqual([b.next(), b.next(), b.uuid()]);
    expect(seededRandom(1).next()).not.toBe(seededRandom(2).next());
  });

  it('next() is in [0,1) and uuid() is UUIDv7-shaped', () => {
    const r = seededRandom(7);
    for (let i = 0; i < 100; i++) {
      const n = r.next();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
      expect(r.uuid()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
  });
});

describe('systemClock', () => {
  it('returns a Date', () => {
    expect(systemClock.now()).toBeInstanceOf(Date);
  });
});
