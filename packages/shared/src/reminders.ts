import type { Item } from './schemas/item.js';

/**
 * Reminder rules live in an item's `data`:
 *   dueDate      "YYYY-MM-DD" the next time it is due
 *   repeat       { unit: 'days' | 'months' | 'years', n } counted from the completion date
 *   enabled      false switches its notifications off (default on)
 *   snoozedUntil "YYYY-MM-DD" hides it until then
 * Everything here is pure and date-only, so the app and the server give the same answers.
 */
export type RepeatUnit = 'days' | 'months' | 'years';
export interface Repeat {
  unit: RepeatUnit;
  n: number;
}
export type DueStatus = 'ok' | 'soon' | 'overdue';

export interface ReminderRule {
  itemId: string;
  title: string;
  type: string;
  dueDate: string;
  /** The date that counts right now: the snooze date when one is set and later than the due date. */
  effectiveDue: string;
  repeat: Repeat | null;
  enabled: boolean;
  done: boolean;
  pinned: boolean;
  assigneeId: string | null;
}

export const SOON_DAYS = 7;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const toMs = (ymd: string) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10));
export const isYmd = (v: unknown): v is string => typeof v === 'string' && YMD.test(v) && !Number.isNaN(toMs(v));
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (ymd: string, n: number): string => fromMs(toMs(ymd) + n * DAY_MS);
/** Whole days from a to b (negative when b is earlier). */
export const daysBetween = (a: string, b: string): number => Math.round((toMs(b) - toMs(a)) / DAY_MS);

export function addMonths(ymd: string, n: number): string {
  const y = +ymd.slice(0, 4);
  const m = +ymd.slice(5, 7) - 1 + n;
  const day = +ymd.slice(8, 10);
  const first = Date.UTC(y, m, 1);
  const last = new Date(Date.UTC(new Date(first).getUTCFullYear(), new Date(first).getUTCMonth() + 1, 0)).getUTCDate();
  const d = new Date(first);
  return fromMs(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), Math.min(day, last)));
}

export function addRepeat(ymd: string, r: Repeat): string {
  if (r.unit === 'days') return addDays(ymd, r.n);
  return addMonths(ymd, r.unit === 'months' ? r.n : r.n * 12);
}

function repeatOf(v: unknown): Repeat | null {
  if (!v || typeof v !== 'object') return null;
  const { unit, n } = v as { unit?: unknown; n?: unknown };
  if ((unit === 'days' || unit === 'months' || unit === 'years') && typeof n === 'number' && Number.isInteger(n) && n > 0) {
    return { unit, n };
  }
  return null;
}

/** The reminder rule an item carries, or null when it has no due date. */
export function reminderRule(item: Item): ReminderRule | null {
  if (item.deletedAt || item.archivedAt) return null;
  const own = item.data.dueDate;
  const custom = item.data.customDue;
  const due = isYmd(own) && isYmd(custom) ? (own < custom ? own : custom) : isYmd(own) ? own : isYmd(custom) ? custom : null;
  if (!due) return null;
  const snooze = item.data.snoozedUntil;
  const effectiveDue = isYmd(snooze) && snooze > due ? snooze : due;
  return {
    itemId: item.id,
    title: item.title,
    type: item.type,
    dueDate: due,
    effectiveDue,
    repeat: repeatOf(item.data.repeat),
    enabled: item.data.enabled !== false,
    done: item.status === 'done',
    pinned: item.pinned,
    assigneeId: item.assigneeId,
  };
}

export function dueStatus(effectiveDue: string, today: string): DueStatus {
  const d = daysBetween(today, effectiveDue);
  return d < 0 ? 'overdue' : d <= SOON_DAYS ? 'soon' : 'ok';
}

function repeatText(r: Repeat): string {
  if (r.unit === 'days') {
    if (r.n % 7 === 0) return r.n === 7 ? 'Every week' : `Every ${r.n / 7} weeks`;
    return r.n === 1 ? 'Every day' : `Every ${r.n} days`;
  }
  if (r.unit === 'months') return r.n === 1 ? 'Every month' : `Every ${r.n} mo`;
  return r.n === 1 ? 'Every year' : `Every ${r.n} yr`;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** "Every 6 mo · Due Sat". One function so the app and push notifications read the same. */
export function formatDueText(rule: Pick<ReminderRule, 'effectiveDue' | 'repeat'>, today: string, locale = 'en-US'): string {
  const d = daysBetween(today, rule.effectiveDue);
  const at = new Date(toMs(rule.effectiveDue));
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...o }).format(at);
  const due =
    d < 0 ? `Overdue ${plural(-d, 'day')}` : d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : d <= 6 ? `Due ${fmt({ weekday: 'short' })}` : `Due ${fmt({ month: 'short', day: 'numeric' })}`;
  return rule.repeat ? `${repeatText(rule.repeat)} · ${due}` : due;
}

/** What to change on an item when its reminder is marked done. Repeating ones move to the next date. */
export function completeReminder(data: Record<string, unknown>, today: string): { status: 'open' | 'done'; data: Record<string, unknown> } {
  const repeat = repeatOf(data.repeat);
  const rest = Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'snoozedUntil'));
  if (!repeat) return { status: 'done', data: { ...rest, completedAt: today } };
  return { status: 'open', data: { ...rest, dueDate: addRepeat(today, repeat), lastDoneAt: today } };
}

export function snoozeReminder(data: Record<string, unknown>, today: string, days: number): Record<string, unknown> {
  return { ...data, snoozedUntil: addDays(today, days) };
}

export const setReminderEnabledData = (data: Record<string, unknown>, enabled: boolean): Record<string, unknown> => ({ ...data, enabled });

// ---------------------------------------------------------------- dashboard

export interface Tile {
  id: string;
  kind: 'reminder' | 'document' | 'bill' | 'chore';
  title: string;
  subtitle: string;
  icon: string;
  pinned: boolean;
  enabled: boolean;
  dueAt: string;
  status: DueStatus;
  assigneeId: string | null;
  href: string;
}
export interface NextUp {
  itemId: string;
  title: string;
  subtitle: string;
  dueAt: string;
  /** 0..1 through the current interval, when the rule repeats. */
  progress?: number;
}
export interface Expiring {
  count: number;
  nearest: { itemId: string; title: string; dueAt: string } | null;
}
export interface Dashboard {
  nextUp: NextUp | null;
  expiring: Expiring;
  tiles: Tile[];
  counts: { overdue: number; dueThisWeek: number; total: number };
}

const ICONS: Record<string, string> = { chore: 'broom', document: 'file-text', vehicle: 'car', bill: 'receipt' };
const KIND = (t: string): Tile['kind'] => (t === 'chore' ? 'chore' : t === 'bill' ? 'bill' : t === 'document' ? 'document' : 'reminder');

export function periodDays(r: Repeat): number {
  return r.unit === 'days' ? r.n : r.unit === 'months' ? r.n * 30 : r.n * 365;
}

export function getDashboard(
  items: Item[],
  opts: { today: string; assigneeId?: string | null; expiringDays?: number; locale?: string },
): Dashboard {
  const { today, assigneeId, expiringDays = 180, locale } = opts;
  const rules = items
    .map(reminderRule)
    .filter((r): r is ReminderRule => !!r && !r.done && (!assigneeId || r.assigneeId === assigneeId));
  const active = rules.filter((r) => r.enabled);
  const overdue = active.filter((r) => r.effectiveDue < today).length;
  const dueThisWeek = active.filter((r) => {
    const d = daysBetween(today, r.effectiveDue);
    return d >= 0 && d <= SOON_DAYS - 1;
  }).length;

  const first = [...active].sort((a, b) => a.effectiveDue.localeCompare(b.effectiveDue))[0];
  const nextUp: NextUp | null = first
    ? {
        itemId: first.itemId,
        title: first.title,
        subtitle: formatDueText(first, today, locale),
        dueAt: first.effectiveDue,
        ...(first.repeat
          ? { progress: Math.max(0, Math.min(1, 1 - daysBetween(today, first.effectiveDue) / periodDays(first.repeat))) }
          : {}),
      }
    : null;

  const limit = addDays(today, expiringDays);
  const docs = items
    .filter((i) => !i.deletedAt && !i.archivedAt && i.type === 'document' && isYmd(i.data.expiresAt) && i.data.expiresAt <= limit)
    .sort((a, b) => String(a.data.expiresAt).localeCompare(String(b.data.expiresAt)));
  const expiring: Expiring = {
    count: docs.length,
    nearest: docs[0] ? { itemId: docs[0].id, title: docs[0].title, dueAt: String(docs[0].data.expiresAt) } : null,
  };

  const tiles: Tile[] = [...rules]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.effectiveDue.localeCompare(b.effectiveDue))
    .map((r) => ({
      id: r.itemId,
      kind: KIND(r.type),
      title: r.title,
      subtitle: formatDueText(r, today, locale),
      icon: ICONS[r.type] ?? 'bell',
      pinned: r.pinned,
      enabled: r.enabled,
      dueAt: r.effectiveDue,
      status: dueStatus(r.effectiveDue, today),
      assigneeId: r.assigneeId,
      href: `/item/${r.itemId}`,
    }));

  return { nextUp, expiring, tiles, counts: { overdue, dueThisWeek, total: overdue + dueThisWeek } };
}

/** "3 things need you this week" (or a friendly all-clear). */
export function dashboardSubtitle(counts: Dashboard['counts']): string {
  if (counts.total === 0) return 'Nothing needs you this week';
  return `${counts.total} ${counts.total === 1 ? 'thing needs' : 'things need'} you this week`;
}
