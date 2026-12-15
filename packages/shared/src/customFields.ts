/**
 * Custom fields (doc 05 4.5). A field definition is stored as an item of type "fielddef"
 * (so it syncs like everything else); values live in the owning item's `custom` record
 * under the definition's key. Pure functions only.
 */
import { addDays, isYmd } from './reminders.js';
import type { Item } from './schemas/item.js';

export const FIELD_DEF_TYPE = 'fielddef';
export const CUSTOM_FIELD_KINDS = ['text', 'number', 'date', 'select', 'url', 'secret', 'file'] as const;
export type CustomFieldKind = (typeof CUSTOM_FIELD_KINDS)[number];
export const CUSTOM_FIELD_LABEL: Record<CustomFieldKind, string> = {
  text: 'Text', number: 'Number', date: 'Date', select: 'Choice', url: 'Link', secret: 'Secret', file: 'File',
};

export interface CustomFieldDef {
  id: string;
  entityType: string;
  label: string;
  kind: CustomFieldKind;
  order: number;
  options: string[];
  required: boolean;
  /** Date fields only: remind this many days before the date. */
  remindDaysBefore: number | null;
}

const isKind = (v: unknown): v is CustomFieldKind => (CUSTOM_FIELD_KINDS as readonly unknown[]).includes(v);

/** Reads a definition from a "fielddef" item; null when the item is not a usable definition. */
export function toFieldDef(item: Item): CustomFieldDef | null {
  if (item.type !== FIELD_DEF_TYPE || item.deletedAt || item.archivedAt) return null;
  const d = item.data;
  if (typeof d.entityType !== 'string' || !isKind(d.kind)) return null;
  return {
    id: item.id,
    entityType: d.entityType,
    label: item.title,
    kind: d.kind,
    order: typeof d.order === 'number' ? d.order : 0,
    options: Array.isArray(d.options) ? d.options.filter((o): o is string => typeof o === 'string') : [],
    required: d.required === true,
    remindDaysBefore: typeof d.remindDaysBefore === 'number' && d.remindDaysBefore >= 0 ? d.remindDaysBefore : null,
  };
}

/** Active definitions for one kind of item, in display order. */
export function listFieldDefs(items: Item[], entityType: string): CustomFieldDef[] {
  return items
    .map(toFieldDef)
    .filter((d): d is CustomFieldDef => !!d && d.entityType === entityType)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

export function fieldDefData(def: Omit<CustomFieldDef, 'id' | 'label'>): Record<string, unknown> {
  return {
    entityType: def.entityType, kind: def.kind, order: def.order, options: def.options,
    required: def.required, remindDaysBefore: def.remindDaysBefore,
  };
}

/** Ids in the new order, to write back as `order` 0..n-1. */
export function reorderIds(ids: string[], from: number, to: number): string[] {
  if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return ids;
  const out = [...ids];
  const [moved] = out.splice(from, 1);
  out.splice(to, 0, moved!);
  return out;
}

/** Same check on client and server. Returns an error message, or null when the value is fine. */
export function validateFieldValue(def: Pick<CustomFieldDef, 'kind' | 'required' | 'options' | 'label'>, value: unknown): string | null {
  const empty = value === undefined || value === null || value === '';
  if (empty) return def.required ? `${def.label} is required` : null;
  switch (def.kind) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? null : `${def.label} must be a number`;
    case 'date':
      return isYmd(value) ? null : `${def.label} must be a date`;
    case 'select':
      return typeof value === 'string' && def.options.includes(value) ? null : `${def.label} must be one of the choices`;
    case 'url':
      return typeof value === 'string' && /^https?:\/\/\S+$/i.test(value) ? null : `${def.label} must be a web link starting with http`;
    case 'file':
      return typeof value === 'string' && value.length > 0 ? null : `${def.label} must be a file`;
    default:
      return typeof value === 'string' ? null : `${def.label} must be text`;
  }
}

/** The day a custom date field should remind: the date minus its lead time. */
export function customReminderDate(def: CustomFieldDef, value: unknown): string | null {
  if (def.kind !== 'date' || def.remindDaysBefore == null || !isYmd(value)) return null;
  return addDays(value, -def.remindDaysBefore);
}

/** Earliest custom reminder date for an item's values, or null. Stored as data.customDue; reminderRule reads it. */
export function earliestCustomDue(defs: CustomFieldDef[], custom: Record<string, unknown>): string | null {
  const dates = defs.map((d) => customReminderDate(d, custom[d.id])).filter((d): d is string => !!d);
  return dates.length ? dates.sort()[0]! : null;
}

/** Returns data with customDue set or removed. */
export function withCustomDue(data: Record<string, unknown>, due: string | null): Record<string, unknown> {
  const { customDue: _drop, ...rest } = data;
  void _drop;
  return due ? { ...rest, customDue: due } : rest;
}

/** Checks submitted values against the household's definitions for that kind of item. Returns the first error, or null. */
export function validateCustomValues(
  defs: Array<Pick<CustomFieldDef, 'id' | 'kind' | 'required' | 'options' | 'label'>>,
  custom: Record<string, unknown>,
  opts: { requireAll: boolean },
): string | null {
  for (const d of defs) {
    if (!opts.requireAll && !(d.id in custom)) continue;
    const err = validateFieldValue(d, custom[d.id]);
    if (err) return err;
  }
  return null;
}

/** A saved set of fields (stored as an item of type "fieldtemplate" so it syncs). */
export const FIELD_TEMPLATE_TYPE = 'fieldtemplate';
export interface FieldTemplateEntry {
  label: string;
  kind: CustomFieldKind;
  options: string[];
  required: boolean;
  remindDaysBefore: number | null;
}

export function templateEntries(defs: CustomFieldDef[]): FieldTemplateEntry[] {
  return defs.map((d) => ({ label: d.label, kind: d.kind, options: d.options, required: d.required, remindDaysBefore: d.remindDaysBefore }));
}

export function readTemplate(item: Item): { id: string; name: string; entries: FieldTemplateEntry[] } | null {
  if (item.type !== FIELD_TEMPLATE_TYPE || item.deletedAt) return null;
  const raw: unknown = item.data.entries;
  if (!Array.isArray(raw)) return null;
  const entries: FieldTemplateEntry[] = [];
  for (const e of raw as Array<Record<string, unknown> | null>) {
    if (!e || typeof e.label !== 'string' || !isKind(e.kind)) continue;
    entries.push({
      label: e.label, kind: e.kind,
      options: Array.isArray(e.options) ? e.options.filter((o): o is string => typeof o === 'string') : [],
      required: e.required === true,
      remindDaysBefore: typeof e.remindDaysBefore === 'number' ? e.remindDaysBefore : null,
    });
  }
  return { id: item.id, name: item.title, entries };
}

/** Entries that are not already defined (same label, any case) for the target kind of item. */
export function entriesToApply(entries: FieldTemplateEntry[], existing: CustomFieldDef[]): FieldTemplateEntry[] {
  const have = new Set(existing.map((d) => d.label.trim().toLowerCase()));
  return entries.filter((e) => !have.has(e.label.trim().toLowerCase()));
}
