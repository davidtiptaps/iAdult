import { describe, expect, it } from 'vitest';
import {
  checklistProgress, cloneChecklistTemplate, completeChore, getWeeklyProgress, listChores, newChecklist, nextAssignee, toggleChecklistItem, undoCompletion, weekStart,
} from '../../src/chores.js';

const TODAY = '2026-12-16'; // Wednesday
const mk = (data: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id: 'c1', title: 'Vacuum', type: 'chore', data, assigneeId: 'a', rotation: null, status: 'open', ...extra,
});

describe('completeChore', () => {
  it('fixed schedule keeps the rhythm and skips missed slots', () => {
    const p = completeChore(mk({ dueDate: '2026-12-10', repeat: { unit: 'days', n: 7 } }), { by: 'a', at: 1, today: TODAY, id: 'x' });
    expect(p.data.dueDate).toBe('2026-12-17');
    expect(p.status).toBe('open');
  });
  it('"after done" counts from today', () => {
    const p = completeChore(mk({ dueDate: '2026-12-10', repeat: { unit: 'days', n: 10 }, repeatMode: 'after' }), { by: 'a', at: 1, today: TODAY, id: 'x' });
    expect(p.data.dueDate).toBe('2026-12-26');
  });
  it('weekday chores go to the next listed day', () => {
    const p = completeChore(mk({ dueDate: TODAY, weekdays: [1, 3] }), { by: 'a', at: 1, today: TODAY, id: 'x' });
    expect(p.data.dueDate).toBe('2026-12-21');
  });
  it('one-off chores become done; rotation picks the next person', () => {
    expect(completeChore(mk({ dueDate: TODAY }), { by: 'a', at: 1, today: TODAY, id: 'x' }).status).toBe('done');
    const rot = { userIds: ['a', 'b'] };
    expect(nextAssignee(rot, 'a')).toBe('b');
    expect(nextAssignee(rot, 'b')).toBe('a');
    const p = completeChore(mk({ dueDate: TODAY, repeat: { unit: 'days', n: 7 } }, { rotation: rot }), { by: 'a', at: 1, today: TODAY, id: 'x' });
    expect(p.assigneeId).toBe('b');
  });
});

describe('undo and progress', () => {
  const base = mk({ dueDate: TODAY, repeat: { unit: 'days', n: 7 } });
  const done = completeChore(base, { by: 'a', at: 1_000_000, today: TODAY, id: 'x' });
  const after = { ...base, ...done };
  it('undo works within 10 minutes only', () => {
    const back = undoCompletion(after, 'x', 1_000_000 + 9 * 60_000)!;
    expect(back.data.dueDate).toBe(TODAY);
    expect(back.data.completions).toEqual([]);
    expect(undoCompletion(after, 'x', 1_000_000 + 11 * 60_000)).toBeNull();
    expect(undoCompletion(after, 'nope', 1_000_000)).toBeNull();
  });
  it('weekly progress counts done and still-open chores', () => {
    expect(weekStart(TODAY)).toBe('2026-12-14');
    const other = { ...mk({ dueDate: '2026-12-18' }), id: 'c2' };
    expect(getWeeklyProgress([after, other], '2026-12-14')).toEqual({ done: 1, total: 2 });
    expect(getWeeklyProgress([after, other], '2026-12-14', 'zzz')).toEqual({ done: 0, total: 0 });
  });
  it('listChores filters by room and shows this week completions as done', () => {
    const rows = listChores([{ ...after, data: { ...after.data, room: 'Kitchen' } }, mk({ dueDate: TODAY, room: 'Bedroom' }, { id: 'c3' })], { today: TODAY, roomId: 'Kitchen' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'done', room: 'Kitchen' });
  });
});

describe('checklists', () => {
  it('clones a template and tracks progress', () => {
    const c = cloneChecklistTemplate('winter', (n) => `s${n}`)!;
    expect(checklistProgress(c.data)).toMatchObject({ done: 0, total: 6 });
    const t = toggleChecklistItem(c.data, 's0');
    expect(checklistProgress(t)).toMatchObject({ done: 1, next: { id: 's1' } });
    expect(cloneChecklistTemplate('nope', String)).toBeNull();
  });
});

describe('seasonal windows and rooms', async () => {
  const m = await import('../../src/chores.js');
  it('knows in and out of season, including a window over New Year', () => {
    expect(m.inSeason({ season: { from: '04-01', to: '10-31' } }, '2026-07-01')).toBe(true);
    expect(m.inSeason({ season: { from: '04-01', to: '10-31' } }, '2026-12-16')).toBe(false);
    expect(m.inSeason({ season: { from: '11-01', to: '03-31' } }, '2026-12-16')).toBe(true);
    expect(m.inSeason({}, '2026-12-16')).toBe(true);
  });
  it('hides off-season chores and jumps the next due date to the window start', () => {
    const lawn = mk({ dueDate: '2026-10-20', repeat: { unit: 'days', n: 14 }, season: { from: '04-01', to: '10-31' } });
    expect(m.listChores([lawn], { today: '2026-12-16' })).toHaveLength(0);
    expect(m.listChores([lawn], { today: '2026-12-16', includeOffSeason: true })).toHaveLength(1);
    expect(m.nextOccurrence(lawn.data, '2026-10-25')).toBe('2027-04-01');
  });
  it('renames and reorders rooms', () => {
    expect(m.renameRoomList(['A', 'B'], 'A', 'C')).toEqual(['C', 'B']);
    expect(m.moveRoom(['A', 'B', 'C'], 2, 0)).toEqual(['C', 'A', 'B']);
    expect(m.listRooms([], [], ['X', 'Y'])).toEqual(['X', 'Y']);
  });
});

describe('newChecklist', () => {
  it('makes one step per non-empty line', () => {
    const c = newChecklist(' Packing ', 'Passports\n\n  Chargers \n', (n) => `s${n}`)!;
    expect(c.title).toBe('Packing');
    expect(c.data.steps).toEqual([{ id: 's0', text: 'Passports', done: false }, { id: 's1', text: 'Chargers', done: false }]);
  });
  it('needs a title', () => {
    expect(newChecklist('  ', 'a', String)).toBeNull();
  });
});
