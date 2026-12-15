import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/schemas/item.js';
import {
  addMonths, completeReminder, dashboardSubtitle, dueStatus, formatDueText, getDashboard, reminderRule, snoozeReminder,
} from '../../src/reminders.js';

const TODAY = '2026-12-10'; // a Thursday

let n = 0;
const item = (over: Partial<Item> & { data?: Record<string, unknown> }): Item =>
  ({
    id: `i${++n}`, householdId: 'h', userId: 'u', ownerId: 'u', type: 'reminder', title: 'T', notes: null, tags: [],
    status: 'open', createdAt: '', updatedAt: '', deletedAt: null, archivedAt: null, version: 1, deviceId: 'd',
    pinned: false, data: {}, custom: {}, visibility: 'household', sensitive: false, assigneeId: null, watcherIds: [],
    rotation: null, sharedWith: [], editedBy: null, ...over,
  }) as Item;

describe('dates', () => {
  it('clamps month ends', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', 2)).toBe('2027-02-15');
  });
});

describe('status and text', () => {
  it('classifies overdue, soon and ok', () => {
    expect(dueStatus('2026-12-09', TODAY)).toBe('overdue');
    expect(dueStatus('2026-12-17', TODAY)).toBe('soon');
    expect(dueStatus('2026-12-18', TODAY)).toBe('ok');
  });
  it('formats due text', () => {
    const r = (effectiveDue: string, repeat: { unit: 'months'; n: number } | null = null) => formatDueText({ effectiveDue, repeat }, TODAY);
    expect(r('2026-12-10')).toBe('Due today');
    expect(r('2026-12-11')).toBe('Due tomorrow');
    expect(r('2026-12-12')).toBe('Due Sat');
    expect(r('2027-01-14')).toBe('Due Jan 14');
    expect(r('2026-12-08')).toBe('Overdue 2 days');
    expect(r('2026-12-09')).toBe('Overdue 1 day');
    expect(r('2027-01-14', { unit: 'months', n: 6 })).toBe('Every 6 mo · Due Jan 14');
  });
});

describe('completing and snoozing', () => {
  it('one-off reminders become done', () => {
    expect(completeReminder({ dueDate: '2026-12-01' }, TODAY)).toEqual({ status: 'done', data: { dueDate: '2026-12-01', completedAt: TODAY } });
  });
  it('repeating reminders move to the next date from the completion date', () => {
    const r = completeReminder({ dueDate: '2026-11-01', repeat: { unit: 'months', n: 6 }, snoozedUntil: '2026-12-20' }, TODAY);
    expect(r.status).toBe('open');
    expect(r.data).toMatchObject({ dueDate: '2027-06-10', lastDoneAt: TODAY });
    expect(r.data.snoozedUntil).toBeUndefined();
  });
  it('snooze moves the effective date, not the due date', () => {
    const it = item({ data: snoozeReminder({ dueDate: '2026-12-10' }, TODAY, 7) });
    expect(reminderRule(it)).toMatchObject({ dueDate: '2026-12-10', effectiveDue: '2026-12-17' });
  });
});

describe('dashboard', () => {
  const items = [
    item({ title: 'Late', data: { dueDate: '2026-12-01' } }),
    item({ title: 'Soon', data: { dueDate: '2026-12-12' } }),
    item({ title: 'Pinned later', pinned: true, data: { dueDate: '2027-03-01', repeat: { unit: 'months', n: 6 } } }),
    item({ title: 'Off', data: { dueDate: '2026-12-11', enabled: false } }),
    item({ title: 'Done', status: 'done', data: { dueDate: '2026-12-02' } }),
    item({ title: 'Passport', type: 'document', data: { expiresAt: '2027-05-10' } }),
    item({ title: 'Far doc', type: 'document', data: { expiresAt: '2030-01-01' } }),
    item({ title: 'Deleted', deletedAt: 'x', data: { dueDate: '2026-12-02' } }),
  ];
  it('computes next up, counts, tiles and expiring from data', () => {
    const d = getDashboard(items, { today: TODAY });
    expect(d.nextUp?.title).toBe('Late');
    expect(d.counts).toEqual({ overdue: 1, dueThisWeek: 1, total: 2 });
    expect(d.tiles.map((t) => t.title)).toEqual(['Pinned later', 'Late', 'Off', 'Soon']);
    expect(d.tiles.find((t) => t.title === 'Off')?.enabled).toBe(false);
    expect(d.expiring).toEqual({ count: 1, nearest: { itemId: expect.any(String), title: 'Passport', dueAt: '2027-05-10' } });
    expect(dashboardSubtitle(d.counts)).toBe('2 things need you this week');
  });
  it('filters by assignee', () => {
    const mine = [item({ title: 'Mine', assigneeId: 'a', data: { dueDate: '2026-12-11' } }), item({ title: 'Theirs', assigneeId: 'b', data: { dueDate: '2026-12-11' } })];
    expect(getDashboard(mine, { today: TODAY, assigneeId: 'a' }).tiles.map((t) => t.title)).toEqual(['Mine']);
  });
  it('gives repeating next-up a progress value', () => {
    const d = getDashboard([items[2]!], { today: TODAY });
    expect(d.nextUp?.progress).toBeGreaterThan(0);
    expect(d.nextUp?.progress).toBeLessThan(1);
  });
});
