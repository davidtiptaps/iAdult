import { describe, expect, it } from 'vitest';
import { fitWithin } from '../../src/lib/imaging';

describe('fitWithin', () => {
  it('keeps small images and scales large ones to the longest side', () => {
    expect(fitWithin(800, 600)).toEqual({ w: 800, h: 600 });
    expect(fitWithin(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ w: 1200, h: 1600 });
  });
});

import { buildPdf } from '../../src/lib/imaging';

describe('buildPdf', () => {
  it('writes a valid cross-reference table for every page', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const bytes = buildPdf([{ jpeg, w: 100, h: 200 }, { jpeg, w: 300, h: 100 }]);
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 2');
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const rows = [...text.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    expect(rows).toHaveLength(masked(text));
    rows.forEach((off, i) => expect(text.slice(off, off + 8)).toBe(`${i + 1} 0 obj\n`));
  });
});

const masked = (t: string) => Number(/xref\n0 (\d+)/.exec(t)![1]) - 1;
