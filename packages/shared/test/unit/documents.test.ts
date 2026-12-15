import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/schemas/item.js';
import { expiryChip, listAttention, renewDocument } from '../../src/documents.js';

const TODAY = '2026-12-10';
let n = 0;
const doc = (title: string, data: Record<string, unknown>, over: Partial<Item> = {}): Item =>
  ({ id: `d${++n}`, type: 'document', title, data, deletedAt: null, archivedAt: null, ...over }) as unknown as Item;

describe('attention list', () => {
  it('orders expired, then expiring by date, then IDs without expiry; ignores far dates and non-IDs', () => {
    const items = [
      doc('Far', { expiresAt: '2030-01-01', category: 'IDs' }),
      doc('Passport', { expiresAt: '2027-02-20', category: 'IDs' }),
      doc('Old licence', { expiresAt: '2026-11-01', category: 'IDs' }),
      doc('Visa', { category: 'IDs' }),
      doc('Lease', { category: 'Home' }),
      doc('Deleted', { expiresAt: '2026-12-11' }, { deletedAt: 'x' }),
    ];
    expect(listAttention(items, TODAY).map((a) => [a.title, a.reason])).toEqual([
      ['Old licence', 'expired'],
      ['Passport', 'expiring'],
      ['Visa', 'missing-expiry'],
    ]);
  });
});

describe('chips', () => {
  it('warns when close or expired', () => {
    expect(expiryChip('2027-05-10', TODAY)).toEqual({ text: 'Exp. May 2027', warn: false });
    expect(expiryChip('2026-12-20', TODAY)).toEqual({ text: 'Expires in 10 days', warn: true });
    expect(expiryChip('2026-12-01', TODAY)).toEqual({ text: 'Expired', warn: true });
    expect(expiryChip(undefined, TODAY)).toBeNull();
  });
});

describe('renewal', () => {
  it('archives the old version and sets the new', () => {
    const old = { category: 'IDs', expiresAt: '2026-12-31', files: [{ id: 'f1', name: 'a.jpg', mime: 'image/jpeg', size: 1 }], fileIds: ['f1'] };
    const next = renewDocument(old, { files: [{ id: 'f2', name: 'b.jpg', mime: 'image/jpeg', size: 2 }], expiresAt: '2036-12-31' }, TODAY) as Record<string, unknown>;
    expect(next.expiresAt).toBe('2036-12-31');
    expect(next.fileIds).toEqual(['f2']);
    expect(next.history).toEqual([{ files: old.files, expiresAt: '2026-12-31', renewedAt: TODAY }]);
    expect(next.category).toBe('IDs');
  });
});
