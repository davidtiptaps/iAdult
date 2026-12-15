import { and, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { PURGE_GRACE_MS } from '../routes/people.js';
import type { AuthService } from '../auth/service.js';
import { devices, itemAccess, items, notifications, passkeys, sessions, users } from '../db/schema.js';
import { daysBetween, reminderRule, type Item } from '@iadult/shared';
import { audit } from './audit.js';
import { effectiveAssignee } from './assignment.js';
import { notify } from './notifications.js';

const WARN_BEFORE_MS = 7 * 86_400_000;

/**
 * Periodic jobs: warn the Owner before a deleted person's private items are removed, remove them
 * after the 30-day grace, and send overdue notices (assignee and, more quietly, watchers).
 */
export async function runHousekeeping(svc: AuthService): Promise<{ purged: number; overdue: number; escalated: number }> {
  const { db } = svc;
  const now = svc.now();
  const nowIso = now.toISOString();
  let purged = 0;

  const pending = db
    .select()
    .from(users)
    .where(and(isNotNull(users.deleteRequestedAt), eq(users.status, 'deactivated')))
    .all();
  const owners = db.select().from(users).where(and(eq(users.role, 'owner'), eq(users.status, 'active'))).all();
  for (const u of pending) {
    const due = new Date(new Date(u.deleteRequestedAt!).getTime() + PURGE_GRACE_MS);
    if (due <= now) {
      db.update(items)
        .set({ deletedAt: nowIso, updatedAt: nowIso, version: sql`${items.version} + 1` })
        .where(and(eq(items.userId, u.id), eq(items.visibility, 'private'), isNull(items.deletedAt)))
        .run();
      db.delete(itemAccess).where(eq(itemAccess.userId, u.id)).run();
      db.delete(passkeys).where(eq(passkeys.userId, u.id)).run();
      db.delete(sessions).where(eq(sessions.userId, u.id)).run();
      db.update(devices).set({ pushSubscription: null }).where(eq(devices.userId, u.id)).run();
      db.update(users).set({ pinHash: null, recoveryHash: null, deleteRequestedAt: null }).where(eq(users.id, u.id)).run();
      audit(db, nowIso, null, 'user.purge', 'user', u.id);
      purged += 1;
    } else if (due.getTime() - now.getTime() <= WARN_BEFORE_MS) {
      for (const o of owners) {
        const already = db
          .select({ id: notifications.id })
          .from(notifications)
          .where(and(eq(notifications.userId, o.id), eq(notifications.kind, 'purge_warning'), eq(notifications.itemId, u.id)))
          .get();
        if (!already) {
          await notify(db, svc.push, now, svc.config.timezone, {
            userId: o.id,
            kind: 'purge_warning',
            category: 'security',
            title: `${u.name}'s private items will be removed on ${due.toISOString().slice(0, 10)}`,
            body: 'Reactivate them before then to keep those items.',
            itemId: u.id,
          });
        }
      }
    }
  }

  // Overdue notices, once per item and person.
  let overdue = 0;
  let escalated = 0;
  const today = nowIso.slice(0, 10);
  const open = db.select().from(items).where(and(isNull(items.deletedAt), isNull(items.archivedAt), lte(items.createdAt, nowIso))).all();
  const activeIds = new Set(db.select({ id: users.id }).from(users).where(eq(users.status, 'active')).all().map((x) => x.id));
  for (const it of open) {
    // Switched-off reminders stay quiet, and a snoozed one waits for its new date.
    const rule = reminderRule(it as unknown as Item);
    const due = rule && rule.enabled ? rule.effectiveDue : null;
    if (!due || due >= today || it.status === 'done') continue;
    const assignee = effectiveAssignee(it.assigneeId, it.rotation, now, (id) => activeIds.has(id));
    const targets = new Set<string>([...(assignee ? [assignee] : []), ...it.watcherIds]);
    for (const uid of targets) {
      const sent = db
        .select({ id: notifications.id })
        .from(notifications)
        .where(and(eq(notifications.userId, uid), eq(notifications.kind, 'overdue'), eq(notifications.itemId, it.id)))
        .get();
      if (sent) continue;
      // Private titles are only ever shown to people who can see the item (assignees of private
      // items are limited to the owner, since others cannot see them).
      const showTitle = it.visibility === 'household' || uid === it.userId;
      const id = await notify(db, svc.push, now, svc.config.timezone, {
        userId: uid,
        kind: 'overdue',
        category: 'overdue',
        title: showTitle ? `Overdue: ${it.title}` : 'Something you follow is overdue',
        itemId: it.id,
      });
      if (id) overdue += 1;
    }
    // Escalation: once overdue by N days, tell the Owner (or the watchers), once per item and person.
    const { escalationDays, escalationTo } = svc.config;
    if (escalationDays > 0 && daysBetween(due, today) >= escalationDays) {
      const heard = escalationTo === 'owner' ? owners.map((o) => o.id) : it.watcherIds.filter((w) => activeIds.has(w));
      for (const uid of heard) {
        const sent = db
          .select({ id: notifications.id })
          .from(notifications)
          .where(and(eq(notifications.userId, uid), eq(notifications.kind, 'escalation'), eq(notifications.itemId, it.id)))
          .get();
        if (sent) continue;
        const showTitle = it.visibility === 'household' || uid === it.userId;
        const id = await notify(db, svc.push, now, svc.config.timezone, {
          userId: uid,
          kind: 'escalation',
          category: 'overdue',
          title: showTitle ? `Still overdue: ${it.title}` : 'Something is still overdue',
          body: `Overdue by ${daysBetween(due, today)} days.`,
          itemId: it.id,
        });
        if (id) escalated += 1;
      }
    }
  }
  return { purged, overdue, escalated };
}
