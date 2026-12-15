import { describe, expect, it } from 'vitest';
import {
  earliestCustomDue, listFieldDefs, reminderRule, reorderIds, validateFieldValue, withCustomDue, type CustomFieldDef, type Item,
} from '../../src/index.js';

const def = (o: Partial<CustomFieldDef> = {}): CustomFieldDef => ({
  id: 'f1', entityType: 'vehicle', label: 'VIN', kind: 'text', order: 0, options: [], required: false, remindDaysBefore: null, ...o,
});
const item = (o: Partial<Item>): Item => ({ id: 'i', type: 'vehicle', title: 'Car', data: {}, custom: {}, deletedAt: null, archivedAt: null, status: null, pinned: false, assigneeId: null, ...o }) as Item;

describe('custom fields', () => {
  it('validates by type', () => {
    expect(validateFieldValue(def({ kind: 'number' }), 'x')).toMatch(/number/);
    expect(validateFieldValue(def({ kind: 'number' }), 4)).toBeNull();
    expect(validateFieldValue(def({ kind: 'date' }), 'next week')).toMatch(/date/);
    expect(validateFieldValue(def({ kind: 'select', options: ['a', 'b'] }), 'c')).toMatch(/choices/);
    expect(validateFieldValue(def({ kind: 'url' }), 'ftp://x')).toMatch(/link/);
    expect(validateFieldValue(def({ required: true }), '')).toMatch(/required/);
    expect(validateFieldValue(def(), undefined)).toBeNull();
  });
  it('lists active definitions of one type in order', () => {
    const mk = (id: string, order: number, entityType = 'vehicle', extra: Partial<Item> = {}) =>
      item({ id, type: 'fielddef', title: id, data: { entityType, kind: 'text', order }, ...extra });
    const out = listFieldDefs([mk('b', 2), mk('a', 1), mk('c', 0, 'document'), mk('d', 3, 'vehicle', { archivedAt: 'x' })], 'vehicle');
    expect(out.map((d) => d.id)).toEqual(['a', 'b']);
  });
  it('reorders', () => expect(reorderIds(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']));
  it('date fields remind before the date and feed the item reminder', () => {
    const d = def({ id: 'reg', kind: 'date', remindDaysBefore: 30 });
    expect(earliestCustomDue([d], { reg: '2027-03-31' })).toBe('2027-03-01');
    expect(earliestCustomDue([def()], {})).toBeNull();
    const data = withCustomDue({ dueDate: '2027-05-01' }, '2027-03-01');
    expect(reminderRule(item({ data: data as Item["data"] }))?.dueDate).toBe('2027-03-01');
    expect(reminderRule(item({ data: { customDue: '2027-03-01' } }))?.dueDate).toBe('2027-03-01');
    expect(withCustomDue(data, null)).toEqual({ dueDate: '2027-05-01' });
  });
});

describe('file fields, templates and validateCustomValues', async () => {
  const m = await import('../../src/customFields.js');
  it('validates file values and required fields', () => {
    const def = { id: 'f1', kind: 'file' as const, required: true, options: [], label: 'Manual' };
    expect(m.validateCustomValues([def], {}, { requireAll: true })).toMatch(/required/);
    expect(m.validateCustomValues([def], {}, { requireAll: false })).toBeNull();
    expect(m.validateCustomValues([def], { f1: 'file-id' }, { requireAll: true })).toBeNull();
  });
  it('skips template entries already defined', () => {
    const entries = [
      { label: 'Plate', kind: 'text' as const, options: [], required: false, remindDaysBefore: null },
      { label: 'Manual', kind: 'file' as const, options: [], required: false, remindDaysBefore: null },
    ];
    const existing = [{ id: 'a', entityType: 'vehicle', label: 'plate', kind: 'text' as const, order: 0, options: [], required: false, remindDaysBefore: null }];
    expect(m.entriesToApply(entries, existing).map((e) => e.label)).toEqual(['Manual']);
  });
});
