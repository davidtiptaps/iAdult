import { and, eq, isNull } from 'drizzle-orm';
import { FIELD_DEF_TYPE, toFieldDef, validateCustomValues } from '@iadult/shared';
import type { Db } from '../db/client.js';
import { items } from '../db/schema.js';
import { decryptBytes, encryptBytes } from './files.js';

/** Encrypted custom-field values are stored as "enc1:" + base64(AES-256-GCM), using keys/files.key. */
const PREFIX = 'enc1:';

/** Ids of the household's Secret field definitions (a value is keyed by its definition's id). */
export function secretFieldIds(db: Db, householdId: string): Set<string> {
  const defs = db
    .select({ id: items.id, data: items.data })
    .from(items)
    .where(and(eq(items.householdId, householdId), eq(items.type, FIELD_DEF_TYPE), isNull(items.deletedAt)))
    .all();
  return new Set(defs.filter((d) => d.data.kind === 'secret').map((d) => d.id));
}

/** Encrypts the values of Secret fields before they are stored. No key (tests) leaves values as they are. */
export function sealCustom(custom: Record<string, unknown>, secretIds: Set<string>, key: Buffer | undefined): Record<string, unknown> {
  if (!key) return custom;
  const out = { ...custom };
  for (const id of secretIds) {
    const v = out[id];
    if (typeof v === 'string' && v !== '' && !v.startsWith(PREFIX)) {
      out[id] = PREFIX + encryptBytes(key, Buffer.from(v, 'utf8')).toString('base64');
    }
  }
  return out;
}

/** Decrypts any sealed value so the API still returns plain text (the app masks it until unlock). */
export function openCustom(custom: Record<string, unknown>, key: Buffer | undefined): Record<string, unknown> {
  if (!key) return custom;
  let out: Record<string, unknown> | undefined;
  for (const [k, v] of Object.entries(custom)) {
    if (typeof v === 'string' && v.startsWith(PREFIX)) {
      out ??= { ...custom };
      try {
        out[k] = decryptBytes(key, Buffer.from(v.slice(PREFIX.length), 'base64')).toString('utf8');
      } catch {
        out[k] = '';
      }
    }
  }
  return out ?? custom;
}

/** Checks custom values against the household's field definitions for this kind of item; returns an error message or null. */
export function checkCustom(db: Db, householdId: string, type: string, custom: Record<string, unknown>, requireAll: boolean): string | null {
  const rows = db
    .select()
    .from(items)
    .where(and(eq(items.householdId, householdId), eq(items.type, FIELD_DEF_TYPE), isNull(items.deletedAt), isNull(items.archivedAt)))
    .all();
  const defs = rows.map((r) => toFieldDef(r as never)).filter((d) => d && d.entityType === type) as NonNullable<ReturnType<typeof toFieldDef>>[];
  return validateCustomValues(defs, custom, { requireAll });
}
