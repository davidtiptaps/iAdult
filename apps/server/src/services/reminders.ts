import { and, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { daysBetween, formatDueText, isYmd, reminderRule, type Item } from '@iadult/shared';
import { canSeeItem, type ItemResource } from '../auth/permissions.js';
import { toActor, type AuthService } from '../auth/service.js';
import { itemAccess, items, reminderEvents, users } from '../db/schema.js';
import { effectiveAssignee } from './assignment.js';
import { notify } from './notifications.js';

/** Today's date (YYYY-MM-DD) where the household lives. */
export function localDate(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * Runs every minute. Announces each reminder that is due today, once per due date and person.
 * Switched-off, done, deleted and snoozed reminders are skipped, so toggling one off stops its
 * notices on the very next run. (Overdue notices are sent by the housekeeping job.)
 */
export async function evaluateRules(svc: AuthService, now: Date): Promise<number> {
  const { db } = svc;
  const today = localDate(now, svc.config.timezone);
  const active = new Set(db.select({ id: users.id }).from(users).where(eq(users.status, 'active')).all().map((u) => u.id));
  const rows = db.select().from(items).where(and(isNull(items.deletedAt), isNull(items.archivedAt))).all();
  let sent = 0;
  sent += await expiryNotices(svc, now, today, rows);
  for (const row of rows) {
    const rule = reminderRule(row as unknown as Item);
    if (!rule || !rule.enabled || rule.done || rule.effectiveDue !== today) continue;
    const to = effectiveAssignee(row.assigneeId, row.rotation, now, (id) => active.has(id)) ?? row.userId;
    const u = db.select().from(users).where(eq(users.id, to)).get();
    if (!u) continue;
    const shared = db.select({ userId: itemAccess.userId, level: itemAccess.level }).from(itemAccess).where(eq(itemAccess.itemId, row.id)).all();
    const res: ItemResource = {
      ownerId: row.userId,
      visibility: row.visibility as ItemResource['visibility'],
      sensitive: row.sensitive,
      sharedWith: shared as ItemResource['sharedWith'],
    };
    if (!canSeeItem(toActor(u), res)) continue;
    const inserted = db
      .insert(reminderEvents)
      .values({ id: uuidv7(), itemId: row.id, dueDate: rule.effectiveDue, kind: 'due', userId: to, at: now.toISOString() })
      .onConflictDoNothing()
      .returning()
      .get();
    if (!inserted) continue;
    await notify(db, svc.push, now, svc.config.timezone, {
      userId: to,
      kind: 'due',
      category: 'general',
      title: row.title,
      body: formatDueText(rule, today),
      itemId: row.id,
      data: { itemId: row.id, actions: ['done', 'snooze1d', 'snooze1w'] },
    });
    sent += 1;
  }
  return sent;
}

/** Document expiry reminders: one notice at 90 days, one at 30 days and one when it expires. */
export const EXPIRY_MARKS = [90, 30, 0] as const;

async function expiryNotices(svc: AuthService, now: Date, today: string, rows: Array<typeof items.$inferSelect>): Promise<number> {
  const { db } = svc;
  let sent = 0;
  for (const row of rows) {
    const exp = row.data.expiresAt;
    if (row.type !== 'document' || !isYmd(exp)) continue;
    const left = daysBetween(today, exp);
    // The tightest mark already passed (so a document added with 20 days left gets the 30-day notice, once).
    const mark = [...EXPIRY_MARKS].reverse().find((m) => left <= m);
    if (mark === undefined) continue;
    const to = row.assigneeId ?? row.userId;
    const u = db.select().from(users).where(eq(users.id, to)).get();
    if (!u || u.status !== 'active') continue;
    const shared = db.select({ userId: itemAccess.userId, level: itemAccess.level }).from(itemAccess).where(eq(itemAccess.itemId, row.id)).all();
    if (!canSeeItem(toActor(u), { ownerId: row.userId, visibility: row.visibility as ItemResource['visibility'], sensitive: row.sensitive, sharedWith: shared as ItemResource['sharedWith'] })) continue;
    const inserted = db
      .insert(reminderEvents)
      .values({ id: uuidv7(), itemId: row.id, dueDate: exp, kind: `expiry-${mark}`, userId: to, at: now.toISOString() })
      .onConflictDoNothing()
      .returning()
      .get();
    if (!inserted) continue;
    const text = left < 0 ? 'has expired' : left === 0 ? 'expires today' : `expires in ${left} ${left === 1 ? 'day' : 'days'}`;
    await notify(db, svc.push, now, svc.config.timezone, {
      userId: to,
      kind: 'expiry',
      category: 'general',
      title: row.sensitive && to !== row.userId ? 'A document is expiring' : `${row.title} ${text}`,
      body: row.sensitive ? '' : 'Open Docs to renew it.',
      itemId: row.id,
      data: { itemId: row.id },
    });
    sent += 1;
  }
  return sent;
}
