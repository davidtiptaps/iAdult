import { addDays, isYmd, type Repeat } from './reminders.js';
import { MAINTENANCE_PRESETS } from './vehicles.js';

/** The big choices on the Add sheet, in order. */
export const QUICK_TYPES = ['reminder', 'document', 'chore', 'bill', 'note', 'thing', 'vehiclelog', 'template'] as const;
export type QuickType = (typeof QUICK_TYPES)[number];

export const QUICK_LABELS: Record<QuickType, string> = {
  reminder: 'Reminder', document: 'Document', chore: 'Chore', thing: 'Car or thing', vehiclelog: 'Vehicle log', bill: 'Bill', note: 'Note', template: 'From template',
};

export interface Defaults { repeat: Repeat | null; dueDate: string | null; everyMiles: number | null }

const KEYWORDS: Array<[RegExp, keyof typeof MAINTENANCE_PRESETS]> = [
  [/\boil\b/i, 'oil'], [/\btire|rotation\b/i, 'tires'], [/\binspection\b/i, 'inspection'], [/\bregistration\b/i, 'registration'], [/\binsurance\b/i, 'insurance'],
];

/** Smart defaults for the minimal form: oil change -> every 6 months or 5,000 mi, bills monthly, chores weekly. */
export function suggestDefaults(type: QuickType, ctx: { title?: string; today: string }): Defaults {
  const none: Defaults = { repeat: null, dueDate: null, everyMiles: null };
  const title = ctx.title ?? '';
  const preset = KEYWORDS.map(([re, k]) => (re.test(title) ? MAINTENANCE_PRESETS[k] : null)).find(Boolean) ?? null;
  if (type === 'vehiclelog' || (type === 'reminder' && preset)) {
    if (!preset) return none;
    return { repeat: preset.everyMonths ? { unit: 'months', n: preset.everyMonths } : null, dueDate: null, everyMiles: preset.everyMiles ?? null };
  }
  if (type === 'bill') return { repeat: { unit: 'months', n: 1 }, dueDate: addDays(ctx.today, 7), everyMiles: null };
  if (type === 'chore') return { repeat: { unit: 'days', n: 7 }, dueDate: addDays(ctx.today, 1), everyMiles: null };
  if (type === 'reminder') return { ...none, dueDate: isYmd(ctx.today) ? addDays(ctx.today, 1) : null };
  return none;
}

/** The item type and data for a quick capture. Vehicle logs are handled separately (they update a vehicle). */
export function quickItem(
  type: Exclude<QuickType, 'thing' | 'vehiclelog' | 'document' | 'template'>,
  f: { title: string; dueDate?: string; repeat?: Repeat | null; amount?: number | null; notes?: string },
): { type: string; title: string; data: Record<string, unknown> } {
  const data: Record<string, unknown> = {};
  if (f.dueDate && isYmd(f.dueDate) && type !== 'note') {
    data.dueDate = f.dueDate;
    if (f.repeat) data.repeat = { unit: f.repeat.unit, n: f.repeat.n };
  }
  if (type === 'bill' && f.amount != null && Number.isFinite(f.amount) && f.amount >= 0) data.amount = f.amount;
  if (f.notes?.trim()) data.notes = f.notes.trim();
  return { type, title: f.title.trim(), data };
}
