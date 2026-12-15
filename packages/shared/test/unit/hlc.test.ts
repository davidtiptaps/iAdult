import { describe, expect, it } from 'vitest';
import { compareHlc, formatHlc, parseHlc, receiveHlc, tickHlc } from '../../src/hlc.js';

describe('hlc', () => {
  it('round trips and sorts as text', () => {
    const a = formatHlc({ ms: 5, counter: 0, node: 'n' });
    const b = formatHlc({ ms: 5, counter: 1, node: 'n' });
    expect(parseHlc(a)).toEqual({ ms: 5, counter: 0, node: 'n' });
    expect(compareHlc(a, b)).toBeLessThan(0);
  });
  it('tick never goes backwards when the wall clock does', () => {
    const t = tickHlc({ ms: 100, counter: 2, node: 'n' }, 50);
    expect(t).toEqual({ ms: 100, counter: 3, node: 'n' });
    expect(tickHlc(t, 200)).toEqual({ ms: 200, counter: 0, node: 'n' });
  });
  it('receive sorts after a remote clock from the future', () => {
    const r = receiveHlc({ ms: 10, counter: 0, node: 'me' }, formatHlc({ ms: 500, counter: 4, node: 'you' }), 20);
    expect(r).toEqual({ ms: 500, counter: 5, node: 'me' });
  });
});
