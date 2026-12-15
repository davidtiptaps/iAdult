import { describe, expect, it } from 'vitest';
import { searchAll } from '../../src/search.js';

const mk = (title: string, o: Record<string, unknown> = {}) =>
  ({ type: 'home', title, notes: null, tags: [], data: {}, ...o }) as never;

describe('searchAll', () => {
  const items = [
    mk('Boiler service', { tags: ['winter'] }),
    mk('Café receipt', { type: 'bill' }),
    mk('Wifi', { type: 'note', notes: 'router password boiler room' }),
    mk('Gone boiler', { deletedAt: '2026-01-01' }),
    mk('Field', { type: 'fielddef', title: 'boiler field' }),
  ];
  it('ranks title above notes and skips deleted and field definitions', () => {
    expect(searchAll(items, 'boil').map((h) => (h.item as { title: string }).title)).toEqual(['Boiler service', 'Wifi']);
  });
  it('needs every word, ignores accents and case', () => {
    expect(searchAll(items, 'CAFE rec')).toHaveLength(1);
    expect(searchAll(items, 'boiler receipt')).toHaveLength(0);
  });
  it('filters by type and returns nothing for an empty query', () => {
    expect(searchAll(items, 'boiler', { types: ['note'] })).toHaveLength(1);
    expect(searchAll(items, '  ')).toEqual([]);
  });
  it('matches tags', () => {
    expect(searchAll(items, 'winter')).toHaveLength(1);
  });
});
