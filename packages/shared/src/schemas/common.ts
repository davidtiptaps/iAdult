import { z } from 'zod';

/** UUIDv7 string identifier (spec section 4). */
export const Id = z.uuidv7();
export type Id = z.infer<typeof Id>;

export const HouseholdId = Id;
export type HouseholdId = z.infer<typeof HouseholdId>;

export const UserId = Id;
export type UserId = z.infer<typeof UserId>;

export const DeviceId = Id;
export type DeviceId = z.infer<typeof DeviceId>;

/** ISO 8601 timestamp, e.g. 2026-12-11T10:45:00.000Z. */
export const IsoTimestamp = z.iso.datetime();
export type IsoTimestamp = z.infer<typeof IsoTimestamp>;

/** Hybrid logical clock value, serialised as a non-empty string. */
export const Hlc = z.string().min(1);
export type Hlc = z.infer<typeof Hlc>;

/** Sync columns carried by every syncable row (spec section 4). */
export const SyncColumns = z.object({
  id: Id,
  updatedAt: Hlc,
  deletedAt: IsoTimestamp.nullable(),
  version: z.number().int().nonnegative(),
  deviceId: DeviceId,
});
export type SyncColumns = z.infer<typeof SyncColumns>;

/** JSON object record used for `data` and `custom` payloads. */
export const JsonRecord = z.record(z.string(), z.json());
export type JsonRecord = z.infer<typeof JsonRecord>;
