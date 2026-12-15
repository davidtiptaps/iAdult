import { describe, expect, it } from 'vitest';
import { quickItem, suggestDefaults } from '../../src/quickAdd.js';

describe('suggestDefaults', () => {
  it('oil change suggests 6 months or 5000 miles', () => {
    expect(suggestDefaults('reminder', { title: 'Oil change', today: '2026-12-16' })).toMatchObject({ repeat: { unit: 'months', n: 6 }, everyMiles: 5000 });
  });
  it('bill repeats monthly, due in a week', () => {
    expect(suggestDefaults('bill', { today: '2026-12-16' })).toMatchObject({ repeat: { unit: 'months', n: 1 }, dueDate: '2026-12-23' });
  });
  it('note has no defaults', () => {
    expect(suggestDefaults('note', { today: '2026-12-16' })).toEqual({ repeat: null, dueDate: null, everyMiles: null });
  });
});

describe('quickItem', () => {
  it('bill keeps amount, due date and repeat', () => {
    expect(quickItem('bill', { title: ' Rent ', dueDate: '2026-12-31', repeat: { unit: 'months', n: 1 }, amount: 1200 })).toEqual({
      type: 'bill', title: 'Rent', data: { dueDate: '2026-12-31', repeat: { unit: 'months', n: 1 }, amount: 1200 },
    });
  });
  it('note ignores due date', () => {
    expect(quickItem('note', { title: 'Wifi', dueDate: '2026-12-31', notes: 'pw' }).data).toEqual({ notes: 'pw' });
  });
});
