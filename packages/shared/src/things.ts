import { isYmd } from './reminders.js';

/** "Things" are non-car belongings (appliances, electronics...), stored as items of type `asset`. Cars stay type `vehicle`. */
export const THING_KINDS = ['Appliance', 'Electronics', 'Furniture', 'Tool', 'Other'] as const;
export type ThingKind = (typeof THING_KINDS)[number];

export interface NewThing { kind?: string; brand?: string; model?: string; serial?: string; purchaseDate?: string; warrantyEnd?: string; notes?: string }

/** Data blob for a new thing. The warranty end doubles as `dueDate` so Today and the digest pick it up. */
export function newThingData(f: NewThing): Record<string, unknown> {
  const d: Record<string, unknown> = { kind: THING_KINDS.includes(f.kind as ThingKind) ? f.kind : 'Other' };
  for (const k of ['brand', 'model', 'serial', 'notes'] as const) if (f[k]?.trim()) d[k] = f[k]!.trim();
  if (f.purchaseDate && isYmd(f.purchaseDate)) d.purchaseDate = f.purchaseDate;
  if (f.warrantyEnd && isYmd(f.warrantyEnd)) {
    d.warrantyEnd = f.warrantyEnd;
    d.dueDate = f.warrantyEnd;
  }
  return d;
}

/** Items (reminders, documents, notes...) attached to a thing or car through `data.thingId`. */
export const linkedItems = <T extends { id: string; data: Record<string, unknown>; deletedAt?: string | null }>(items: T[], thingId: string): T[] =>
  items.filter((i) => !i.deletedAt && i.data.thingId === thingId);
