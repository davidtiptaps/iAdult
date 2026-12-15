import { z } from 'zod';

/**
 * Hybrid logical clock. Serialised as `<ms 15 digits>-<counter 4 hex>-<node>` so plain string
 * comparison gives the right order, and clocks from two devices can be compared field by field.
 */
export interface HlcState {
  ms: number;
  counter: number;
  node: string;
}

const pad = (n: number, w: number, radix = 10) => n.toString(radix).padStart(w, radix === 16 ? '0' : '0');

export function formatHlc(s: HlcState): string {
  return `${pad(s.ms, 15)}-${pad(s.counter, 4, 16)}-${s.node}`;
}

export function parseHlc(v: string): HlcState | null {
  const m = /^(\d{15})-([0-9a-f]{4})-(.+)$/.exec(v);
  if (!m) return null;
  return { ms: Number(m[1]), counter: parseInt(m[2]!, 16), node: m[3]! };
}

export const HlcString = z.string().regex(/^\d{15}-[0-9a-f]{4}-.+$/);

/** Newer clock wins; ties break on the node id so every device agrees. Returns <0, 0 or >0. */
export const compareHlc = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Local tick: call before every local write. */
export function tickHlc(prev: HlcState, wallMs: number): HlcState {
  const ms = Math.max(prev.ms, wallMs);
  return { ms, counter: ms === prev.ms ? prev.counter + 1 : 0, node: prev.node };
}

/** Merge a clock seen from another device so later local writes sort after it. */
export function receiveHlc(local: HlcState, remote: string, wallMs: number): HlcState {
  const r = parseHlc(remote);
  if (!r) return tickHlc(local, wallMs);
  const ms = Math.max(local.ms, r.ms, wallMs);
  let counter = 0;
  if (ms === local.ms && ms === r.ms) counter = Math.max(local.counter, r.counter) + 1;
  else if (ms === local.ms) counter = local.counter + 1;
  else if (ms === r.ms) counter = r.counter + 1;
  return { ms, counter, node: local.node };
}
