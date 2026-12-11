import { z } from 'zod';
import { HouseholdId, IsoTimestamp, JsonRecord, SyncColumns, UserId } from './common.js';

/** Generic item with the common columns from spec section 7. */
export const Item = SyncColumns.extend({
  householdId: HouseholdId,
  userId: UserId,
  type: z.string().min(1),
  title: z.string().min(1),
  notes: z.string().nullable(),
  tags: z.array(z.string()),
  status: z.string().nullable(),
  createdAt: IsoTimestamp,
  archivedAt: IsoTimestamp.nullable(),
  pinned: z.boolean(),
  data: JsonRecord,
  custom: JsonRecord,
});
export type Item = z.infer<typeof Item>;

export const ItemCreate = z.object({
  id: SyncColumns.shape.id.optional(),
  type: z.string().min(1),
  title: z.string().min(1),
  notes: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
  status: z.string().nullable().optional(),
  pinned: z.boolean().default(false),
  data: JsonRecord.default({}),
  custom: JsonRecord.default({}),
});
export type ItemCreate = z.infer<typeof ItemCreate>;

export const ItemUpdate = z.object({
  title: z.string().min(1).optional(),
  notes: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  status: z.string().nullable().optional(),
  archivedAt: IsoTimestamp.nullable().optional(),
  pinned: z.boolean().optional(),
  data: JsonRecord.optional(),
  custom: JsonRecord.optional(),
});
export type ItemUpdate = z.infer<typeof ItemUpdate>;
