import { z } from 'zod';
import { HouseholdId, IsoTimestamp, JsonRecord, SyncColumns, UserId } from './common.js';

export const Visibility = z.enum(['household', 'private', 'shared']);
export type Visibility = z.infer<typeof Visibility>;

export const SharedWith = z.array(z.object({ userId: UserId, level: z.enum(['view', 'edit']) }));
export type SharedWith = z.infer<typeof SharedWith>;

/** Alternates weekly between the listed people. */
export const Rotation = z.object({ userIds: z.array(UserId).min(2) });
export type Rotation = z.infer<typeof Rotation>;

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
  ownerId: UserId,
  visibility: Visibility,
  sensitive: z.boolean(),
  assigneeId: UserId.nullable(),
  watcherIds: z.array(UserId),
  rotation: Rotation.nullable(),
  sharedWith: SharedWith,
  editedBy: UserId.nullable(),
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
  visibility: Visibility.default('household'),
  sensitive: z.boolean().default(false),
  assigneeId: UserId.nullable().optional(),
  watcherIds: z.array(UserId).default([]),
  rotation: Rotation.nullable().optional(),
  sharedWith: SharedWith.default([]),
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
  visibility: Visibility.optional(),
  sensitive: z.boolean().optional(),
  assigneeId: UserId.nullable().optional(),
  watcherIds: z.array(UserId).optional(),
  rotation: Rotation.nullable().optional(),
  sharedWith: SharedWith.optional(),
});
export type ItemUpdate = z.infer<typeof ItemUpdate>;
