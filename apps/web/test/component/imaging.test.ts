import { describe, expect, it } from 'vitest';
import { fitWithin } from '../../src/lib/imaging';

describe('fitWithin', () => {
  it('keeps small images and scales large ones to the longest side', () => {
    expect(fitWithin(800, 600)).toEqual({ w: 800, h: 600 });
    expect(fitWithin(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ w: 1200, h: 1600 });
  });
});
