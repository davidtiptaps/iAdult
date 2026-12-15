import { and, eq, inArray, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { Clock } from '@iadult/shared';
import { sha256, randomToken } from '../auth/secrets.js';
import type { Role } from '../auth/permissions.js';
import { FIXED_HOUSEHOLD_ID, FIXED_USER_ID, type Config } from '../config.js';
import type { Db } from '../db/client.js';
import { households, setupTokens, userPrefs, users } from '../db/schema.js';
import { defaultPrefs } from './notifications.js';

export const SETUP_TOKEN_MS = 24 * 3_600_000;
export const INVITE_TOKEN_MS = 72 * 3_600_000;

/** True once someone has completed first-run setup. */
export function hasUsers(db: Db): boolean {
  return !!db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.status, ['active', 'deactivated']))
    .get();
}

export function baseUrl(config: Config): string {
  return config.publicUrl ?? `http://localhost:${config.port}`;
}

/** Creates a fresh one-time setup link, voiding any earlier unused one. Null when users exist. */
export function createSetupLink(
  db: Db,
  config: Config,
  clock: Clock,
  kind: 'setup' | 'owner-reset' = 'setup',
): { url: string; expiresAt: string } | null {
  if (kind === 'setup' && hasUsers(db)) return null;
  const now = clock.now();
  db.update(setupTokens)
    .set({ usedAt: now.toISOString() })
    .where(and(isNull(setupTokens.usedAt)))
    .run();
  const token = randomToken(24);
  const expiresAt = new Date(now.getTime() + SETUP_TOKEN_MS).toISOString();
  db.insert(setupTokens)
    .values({ id: uuidv7(), tokenHash: sha256(token), kind, expiresAt, createdAt: now.toISOString() })
    .run();
  return { url: `${baseUrl(config)}/setup?token=${token}`, expiresAt };
}

export function findSetupToken(db: Db, clock: Clock, token: string) {
  const row = db.select().from(setupTokens).where(eq(setupTokens.tokenHash, sha256(token))).get();
  if (!row || row.usedAt || new Date(row.expiresAt) <= clock.now()) return null;
  return row;
}

export interface NewProfile {
  name: string;
  initials: string;
  color: string;
}

export function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0]![0]! + parts[parts.length - 1]![0]! : name.trim().slice(0, 2))
    .toUpperCase();
}

/** Inserts a user plus default preferences. */
export function insertUser(
  db: Db,
  nowIso: string,
  v: {
    id?: string;
    householdId: string;
    profile: NewProfile;
    role: Role;
    pinHash?: string | null;
    recoveryHash: string;
    timezone?: string | null;
  },
): string {
  const id = v.id ?? uuidv7();
  db.insert(users)
    .values({
      id,
      householdId: v.householdId,
      name: v.profile.name,
      initials: v.profile.initials || makeInitials(v.profile.name),
      color: v.profile.color,
      role: v.role,
      status: 'active',
      pinHash: v.pinHash ?? null,
      recoveryHash: v.recoveryHash,
      timezone: v.timezone ?? null,
      createdAt: nowIso,
    })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        name: v.profile.name,
        initials: v.profile.initials || makeInitials(v.profile.name),
        color: v.profile.color,
        role: v.role,
        status: 'active',
        pinHash: v.pinHash ?? null,
        recoveryHash: v.recoveryHash,
        timezone: v.timezone ?? null,
      },
    })
    .run();
  const d = defaultPrefs();
  db.insert(userPrefs)
    .values({ userId: id, categories: d.categories, units: d.units })
    .onConflictDoNothing()
    .run();
  return id;
}

/**
 * Creates the household and its first Owner. A development database from before doc 04 has a fixed
 * demo household and user that own the existing items: the new Owner takes over those rows so the
 * items are kept.
 */
export function createHouseholdWithOwner(
  db: Db,
  nowIso: string,
  v: { householdName: string; profile: NewProfile; pinHash: string | null; recoveryHash: string; timezone: string },
): { householdId: string; userId: string } {
  return db.transaction((tx) => {
    const legacyUser = tx.select().from(users).where(eq(users.id, FIXED_USER_ID)).get();
    const legacyHousehold = tx.select().from(households).where(eq(households.id, FIXED_HOUSEHOLD_ID)).get();
    const householdId = legacyHousehold ? FIXED_HOUSEHOLD_ID : uuidv7();
    if (legacyHousehold) {
      tx.update(households)
        .set({ name: v.householdName, timezone: v.timezone })
        .where(eq(households.id, householdId))
        .run();
    } else {
      tx.insert(households)
        .values({ id: householdId, name: v.householdName, timezone: v.timezone, createdAt: nowIso })
        .run();
    }
    const userId = insertUser(tx as unknown as Db, nowIso, {
      id: legacyUser ? FIXED_USER_ID : undefined,
      householdId,
      profile: v.profile,
      role: 'owner',
      pinHash: v.pinHash,
      recoveryHash: v.recoveryHash,
      timezone: v.timezone,
    });
    return { householdId, userId };
  });
}
