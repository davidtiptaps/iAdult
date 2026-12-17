import { addDays, addRepeat, daysBetween, dueStatus, isYmd, type DueStatus, type Repeat } from './reminders.js';

/**
 * Chores are items of type "chore". Everything lives in `item.data` (pure functions, date-only):
 *   dueDate "YYYY-MM-DD", repeat {unit,n}, repeatMode "fixed" | "after" (X days after done),
 *   weekdays [0-6] (weekly on those days, 0 = Sunday), room, completions [Completion].
 * Checklists are items of type "checklist": data.steps [{id,text,done}].
 */
export interface Completion {
  id: string;
  by: string;
  date: string;
  at: number;
  prevDue: string | null;
  prevAssigneeId: string | null;
  prevStatus: string | null;
}
export interface ChoreLike {
  data: Record<string, unknown>;
  assigneeId: string | null;
  rotation: { userIds: string[] } | null;
  status: string | null;
}
export interface ChorePatch { data: Record<string, unknown>; assigneeId: string | null; status: string | null }

export const UNDO_WINDOW_MS = 10 * 60_000;
export const DEFAULT_ROOMS = ['Kitchen', 'Bathroom', 'Living room', 'Bedroom', 'Outside'];

export const completionsOf = (d: Record<string, unknown>): Completion[] =>
  Array.isArray(d.completions) ? (d.completions as Completion[]).filter((c) => c && isYmd(c.date)) : [];

const dow = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
const weekdaysOf = (d: Record<string, unknown>): number[] =>
  Array.isArray(d.weekdays) ? (d.weekdays as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6) : [];
const repeatOf = (d: Record<string, unknown>): Repeat | null => {
  const r = d.repeat as { unit?: string; n?: number } | undefined;
  return r && (r.unit === 'days' || r.unit === 'months' || r.unit === 'years') && Number.isInteger(r.n) && r.n! > 0
    ? { unit: r.unit, n: r.n! } as Repeat
    : null;
};

/** Seasonal window: data.season = { from: "MM-DD", to: "MM-DD" }. The window may wrap the new year (Nov-Mar). */
export interface Season { from: string; to: string }
const isMd = (v: unknown): v is string => typeof v === 'string' && /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v);
export function seasonOf(d: Record<string, unknown>): Season | null {
  const s = d.season as { from?: unknown; to?: unknown } | undefined;
  return s && isMd(s.from) && isMd(s.to) ? { from: s.from, to: s.to } : null;
}
export function inSeason(d: Record<string, unknown>, ymd: string): boolean {
  const s = seasonOf(d);
  if (!s) return true;
  const md = ymd.slice(5);
  return s.from <= s.to ? md >= s.from && md <= s.to : md >= s.from || md <= s.to;
}
/** First date on or after `ymd` that is inside the window (within 366 days). */
export function nextInSeason(d: Record<string, unknown>, ymd: string): string {
  if (inSeason(d, ymd)) return ymd;
  const s = seasonOf(d)!;
  const year = Number(ymd.slice(0, 4));
  for (const y of [year, year + 1]) {
    const cand = `${y}-${s.from}`;
    if (cand >= ymd) return cand;
  }
  return ymd;
}

/** The next due date after finishing on `today`; null when the chore does not repeat. */
function nextRaw(data: Record<string, unknown>, today: string): string | null {
  const days = weekdaysOf(data);
  if (days.length) {
    for (let i = 1; i <= 7; i++) if (days.includes(dow(addDays(today, i)))) return addDays(today, i);
  }
  const rep = repeatOf(data);
  if (!rep) return null;
  if (data.repeatMode === 'after' || !isYmd(data.dueDate)) return addRepeat(today, rep);
  let next = addRepeat(data.dueDate, rep);
  while (next <= today) next = addRepeat(next, rep); // fixed schedule: skip missed slots
  return next;
}

export function nextOccurrence(data: Record<string, unknown>, today: string): string | null {
  const n = nextRaw(data, today);
  return n ? nextInSeason(data, n) : null;
}

/** Next person in the rotation after `current` (first person when current is not listed). */
export function nextAssignee(rotation: { userIds: string[] } | null, current: string | null): string | null {
  if (!rotation || !rotation.userIds.length) return current;
  const i = current ? rotation.userIds.indexOf(current) : -1;
  return rotation.userIds[(i + 1) % rotation.userIds.length]!;
}

export function completeChore(chore: ChoreLike, o: { by: string; at: number; today: string; id: string }): ChorePatch {
  const c: Completion = {
    id: o.id, by: o.by, date: o.today, at: o.at,
    prevDue: isYmd(chore.data.dueDate) ? chore.data.dueDate : null,
    prevAssigneeId: chore.assigneeId, prevStatus: chore.status,
  };
  const data: Record<string, unknown> = { ...chore.data, completions: [...completionsOf(chore.data), c].slice(-60) };
  delete data.snoozedUntil;
  const next = nextOccurrence(chore.data, o.today);
  if (next) {
    data.dueDate = next;
    return { data, assigneeId: nextAssignee(chore.rotation, chore.assigneeId), status: 'open' };
  }
  return { data, assigneeId: chore.assigneeId, status: 'done' };
}

/** Reverses a completion made in the last 10 minutes. Null when it is too late or unknown. */
export function undoCompletion(chore: ChoreLike, completionId: string, nowMs: number): ChorePatch | null {
  const all = completionsOf(chore.data);
  const c = all.find((x) => x.id === completionId);
  if (!c || nowMs - c.at > UNDO_WINDOW_MS) return null;
  const data: Record<string, unknown> = { ...chore.data, completions: all.filter((x) => x.id !== completionId) };
  if (c.prevDue) data.dueDate = c.prevDue;
  return { data, assigneeId: c.prevAssigneeId, status: c.prevStatus };
}

/** Monday of the week containing `ymd`. */
export function weekStart(ymd: string): string {
  return addDays(ymd, -((dow(ymd) + 6) % 7));
}

interface ChoreItem extends ChoreLike { id: string; title: string; type: string; deletedAt?: string | null; archivedAt?: string | null }

const live = (items: ChoreItem[]) => items.filter((i) => i.type === 'chore' && !i.deletedAt && !i.archivedAt);

/** Done = completions this week. Total = done + chores still due by Sunday (overdue included). */
export function getWeeklyProgress(items: ChoreItem[], start: string, userId?: string | null): { done: number; total: number } {
  const end = addDays(start, 6);
  let done = 0;
  let open = 0;
  for (const i of live(items)) {
    done += completionsOf(i.data).filter((c) => c.date >= start && c.date <= end && (!userId || c.by === userId)).length;
    const due = i.data.dueDate;
    if (i.status !== 'done' && isYmd(due) && due <= end && (!userId || i.assigneeId === userId)) open++;
  }
  return { done, total: done + open };
}

export interface ChoreRow {
  id: string; title: string; room: string; assigneeId: string | null; dueDate: string | null;
  status: DueStatus | 'done'; dueText: string; lastCompletionId: string | null;
}

function dueText(dueDate: string | null, today: string, data: Record<string, unknown>): string {
  const rep = repeatOf(data);
  const freq = weekdaysOf(data).length ? 'Weekly' : rep ? (rep.unit === 'days' ? (rep.n === 1 ? 'Daily' : rep.n % 7 === 0 ? (rep.n === 7 ? 'Weekly' : `Every ${rep.n / 7} weeks`) : `Every ${rep.n} days`) : rep.unit === 'months' ? (rep.n === 1 ? 'Monthly' : `Every ${rep.n} months`) : (rep.n === 1 ? 'Yearly' : `Every ${rep.n} years`)) : 'Once';
  if (!dueDate) return freq;
  const d = daysBetween(today, dueDate);
  const when = d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : d < 0 ? `${-d} day${d === -1 ? '' : 's'} overdue` : `due in ${d} days`;
  return `${freq} · ${when}`;
}

export function listChores(items: ChoreItem[], o: { today: string; roomId?: string | null; assigneeId?: string | null; includeOffSeason?: boolean }): ChoreRow[] {
  const ws = weekStart(o.today);
  const rows = live(items)
    .filter((i) => (!o.roomId || (i.data.room ?? '') === o.roomId) && (!o.assigneeId || i.assigneeId === o.assigneeId))
    .filter((i) => o.includeOffSeason || inSeason(i.data, o.today))
    .map((i): ChoreRow => {
      const due = isYmd(i.data.dueDate) ? i.data.dueDate : null;
      const last = completionsOf(i.data).at(-1) ?? null;
      const doneNow = i.status === 'done' || (!!last && last.date >= ws && (!due || due > o.today));
      return {
        id: i.id, title: i.title, room: typeof i.data.room === 'string' ? i.data.room : '', assigneeId: i.assigneeId, dueDate: due,
        status: doneNow ? 'done' : due ? dueStatus(due, o.today) : 'ok', dueText: dueText(due, o.today, i.data),
        lastCompletionId: last?.id ?? null,
      };
    });
  const rank = (r: ChoreRow) => (r.status === 'done' ? 1 : 0);
  return rows.sort((a, b) => rank(a) - rank(b) || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9') || a.title.localeCompare(b.title));
}

export const ROOM_LIST_TYPE = 'roomlist';

/** Saved room order (an item of type "roomlist", data.rooms). Null when never customised. */
export function savedRooms(items: Array<{ type: string; data: Record<string, unknown>; deletedAt?: string | null }>): string[] | null {
  const it = items.find((i) => i.type === ROOM_LIST_TYPE && !i.deletedAt);
  return it && Array.isArray(it.data.rooms) ? (it.data.rooms as unknown[]).filter((r): r is string => typeof r === 'string' && !!r) : null;
}

/** Rooms in order: the saved order if there is one (plus any room chores use), otherwise defaults plus rooms in use. */
export function listRooms(items: ChoreItem[], extra: string[] = [], saved: string[] | null = null): string[] {
  const used = live(items).map((i) => i.data.room).filter((r): r is string => typeof r === 'string' && !!r);
  return [...new Set([...(saved ?? DEFAULT_ROOMS), ...used, ...extra])];
}

/** Chore ids whose room must change when a room is renamed. */
export function choresInRoom(items: ChoreItem[], room: string): string[] {
  return live(items).filter((i) => i.data.room === room).map((i) => i.id);
}

export function renameRoomList(rooms: string[], from: string, to: string): string[] {
  const t = to.trim();
  if (!t) return rooms;
  return [...new Set(rooms.map((r) => (r === from ? t : r)))];
}

export function moveRoom(rooms: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || to < 0 || from >= rooms.length || to >= rooms.length) return rooms;
  const out = [...rooms];
  const [m] = out.splice(from, 1);
  out.splice(to, 0, m!);
  return out;
}

// ---- checklists ----
export interface Step { id: string; text: string; done: boolean }
export const CHECKLIST_TEMPLATES: Record<string, { name: string; steps: string[] }> = {
  winter: { name: 'Winter prep', steps: ['Drain outdoor hoses', 'Check heating filter', 'Seal window drafts', 'Test smoke alarms', 'Stock salt and shovel', 'Clean gutters'] },
  spring: { name: 'Spring cleaning', steps: ['Wash windows', 'Declutter closets', 'Deep clean kitchen', 'Wash curtains', 'Service air conditioner', 'Clear garden beds'] },
  moving: { name: 'Moving', steps: ['Book movers', 'Forward mail', 'Update address on accounts', 'Pack room by room', 'Take meter readings', 'Final clean'] },
};

export const stepsOf = (d: Record<string, unknown>): Step[] => (Array.isArray(d.steps) ? (d.steps as Step[]).filter((s) => s && typeof s.text === 'string') : []);

/** Data for a new checklist item cloned from a template. Null for an unknown template. */
export function cloneChecklistTemplate(templateId: string, newId: (n: number) => string): { title: string; data: Record<string, unknown> } | null {
  const t = CHECKLIST_TEMPLATES[templateId];
  if (!t) return null;
  return { title: t.name, data: { templateId, steps: t.steps.map((text, i) => ({ id: newId(i), text, done: false })) } };
}

/** Data for a custom checklist: one step per non-empty line. Null when the title is empty. */
export function newChecklist(title: string, stepsText: string, newId: (n: number) => string): { title: string; data: Record<string, unknown> } | null {
  const t = title.trim();
  if (!t) return null;
  const lines = stepsText.split('\n').map((l) => l.trim()).filter(Boolean);
  return { title: t, data: { steps: lines.map((text, i) => ({ id: newId(i), text, done: false })) } };
}

export function toggleChecklistItem(data: Record<string, unknown>, stepId: string): Record<string, unknown> {
  return { ...data, steps: stepsOf(data).map((s) => (s.id === stepId ? { ...s, done: !s.done } : s)) };
}

export function checklistProgress(data: Record<string, unknown>): { done: number; total: number; next: Step | null } {
  const s = stepsOf(data);
  return { done: s.filter((x) => x.done).length, total: s.length, next: s.find((x) => !x.done) ?? null };
}
