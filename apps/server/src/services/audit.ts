import { v7 as uuidv7 } from 'uuid';
import type { Db } from '../db/client.js';
import { auditLog } from '../db/schema.js';

/** Records who did what. `meta` must never contain titles of private items. */
export function audit(
  db: Db,
  nowIso: string,
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string | null,
  meta: Record<string, unknown> = {},
): void {
  db.insert(auditLog)
    .values({ id: uuidv7(), actorId, action, targetType, targetId, at: nowIso, metaRedacted: meta })
    .run();
}
