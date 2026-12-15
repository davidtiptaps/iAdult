import { eq } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { daysBetween, reminderRule, type Item } from '@iadult/shared';
import { canSeeItem, type ItemResource } from '../auth/permissions.js';
import { toActor, type AuthService } from '../auth/service.js';
import { itemAccess, items, reminderEvents, userPrefs, users } from '../db/schema.js';
import { effectiveAssignee } from './assignment.js';
import { localHHMM, notify } from './notifications.js';
import { localDate } from './reminders.js';

export const DIGEST_DAYS = 7;

/**
 * Daily digest: once per person per day, at or after their chosen digest time, one notice listing
 * what is overdue and what is due in the next 7 days (assigned to them or watched by them, and
 * visible to them). Nothing is sent on a day with nothing to report. Tapping it opens Today, where
 * each item opens to its own Done and Snooze buttons (iPhone shows no notification buttons).
 */
export async function sendDigests(svc: AuthService, now: Date): Promise<number> {
  const { db } = svc;
  const people = db.select().from(users).where(eq(users.status, 'active')).all();
  const activeIds = new Set(people.map((u) => u.id));
  const rows = db.select().from(items).all().filter((r) => !r.deletedAt && !r.archivedAt);
  let sent = 0;
  for (const u of people) {
    const tz = u.timezone ?? svc.config.timezone;
    const prefs = db.select().from(userPrefs).where(eq(userPrefs.userId, u.id)).get();
    if (localHHMM(now, tz) < (prefs?.digestTime ?? '08:00')) continue;
    const today = localDate(now, tz);
    const overdue: string[] = [];
    const soon: string[] = [];
    for (const row of rows) {
      const rule = reminderRule(row as unknown as Item);
      if (!rule || !rule.enabled || rule.done) continue;
      const mine = (effectiveAssignee(row.assigneeId, row.rotation, now, (id) => activeIds.has(id)) ?? row.userId) === u.id;
      if (!mine && !row.watcherIds.includes(u.id)) continue;
      const left = daysBetween(today, rule.effectiveDue);
      if (left > DIGEST_DAYS) continue;
      const shared = db.select({ userId: itemAccess.userId, level: itemAccess.level }).from(itemAccess).where(eq(itemAccess.itemId, row.id)).all();
      const res: ItemResource = {
        ownerId: row.userId,
        visibility: row.visibility as ItemResource['visibility'],
        sensitive: row.sensitive,
        sharedWith: shared as ItemResource['sharedWith'],
      };
      if (!canSeeItem(toActor(u), res)) continue;
      (left < 0 ? overdue : soon).push(row.title);
    }
    if (overdue.length + soon.length === 0) continue;
    const inserted = db
      .insert(reminderEvents)
      .values({ id: uuidv7(), itemId: 'digest', dueDate: today, kind: 'digest', userId: u.id, at: now.toISOString() })
      .onConflictDoNothing()
      .returning()
      .get();
    if (!inserted) continue;
    const parts: string[] = [];
    if (overdue.length) parts.push(`${overdue.length} overdue`);
    if (soon.length) parts.push(`${soon.length} due in the next ${DIGEST_DAYS} days`);
    const names = [...overdue, ...soon];
    await notify(db, svc.push, now, svc.config.timezone, {
      userId: u.id,
      kind: 'digest',
      category: 'digest',
      title: `Today: ${parts.join(', ')}`,
      body: names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : ''),
    });
    sent += 1;
  }
  return sent;
}
