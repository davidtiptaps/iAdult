import { z } from 'zod';
import { Id, JsonRecord } from './common.js';
import { HlcString } from '../hlc.js';

/** One local change waiting to be sent. `fields` holds only the fields that changed. */
export const SyncMutation = z.object({
  mutationId: z.uuidv7(),
  op: z.enum(['create', 'update', 'delete']),
  itemId: Id,
  hlc: HlcString,
  fields: JsonRecord.optional(),
});
export type SyncMutation = z.infer<typeof SyncMutation>;

export const SyncPushRequest = z.object({ mutations: z.array(SyncMutation).max(200) });
export type SyncPushRequest = z.infer<typeof SyncPushRequest>;

export const SyncResult = z.object({
  mutationId: z.string(),
  status: z.enum(['accepted', 'rejected']),
  reason: z.string().optional(),
});
export type SyncResult = z.infer<typeof SyncResult>;
