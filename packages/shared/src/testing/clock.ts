import type { Clock } from '../clock.js';

export interface Advance {
  days?: number;
  hours?: number;
  minutes?: number;
}

export interface FixedClock extends Clock {
  advance(by: number | Advance): void;
  set(iso: string): void;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function parse(iso: string): number {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error(`Invalid ISO date: ${iso}`);
  return t;
}

/** A clock that only moves when told to. `advance` takes milliseconds or {days,hours,minutes}. */
export function fixedClock(iso: string): FixedClock {
  let t = parse(iso);
  return {
    now: () => new Date(t),
    advance(by) {
      t +=
        typeof by === 'number'
          ? by
          : (by.days ?? 0) * DAY + (by.hours ?? 0) * HOUR + (by.minutes ?? 0) * MINUTE;
    },
    set(next) {
      t = parse(next);
    },
  };
}
