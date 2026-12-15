import { and, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { authorize, ROLES } from '../auth/permissions.js';
import { hashSecret, PIN_PATTERN, verifySecret } from '../auth/secrets.js';
import { AuthService, requireAuth, type UserRow } from '../auth/service.js';
import {
  devices,
  households,
  items,
  notifications,
  passkeys,
  userPrefs,
  users,
} from '../db/schema.js';
import { audit } from '../services/audit.js';
import { notify, NOTIFICATION_CATEGORIES } from '../services/notifications.js';

export const publicUser = (u: UserRow) => ({
  id: u.id,
  name: u.name,
  initials: u.initials,
  color: u.color,
  role: u.role,
  status: u.status,
  lastSeenAt: u.lastSeenAt,
});

const forbidden = (reply: FastifyReply) =>
  reply.code(403).send({ error: 'forbidden', message: 'You do not have permission to do that.' });
const bad = (reply: FastifyReply, issues?: unknown) => reply.code(400).send({ error: 'Bad Request', issues });
const missing = (reply: FastifyReply) => reply.code(404).send({ error: 'Not Found' });

const Hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export function activeOwnerCount(svc: AuthService, excludeId?: string): number {
  const rows = svc.db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'owner'), eq(users.status, 'active')))
    .all();
  return rows.filter((r) => r.id !== excludeId).length;
}

export function peopleRoutes(app: FastifyInstance, svc: AuthService): void {
  const { db } = svc;
  const auth = requireAuth(svc);
  const nowIso = () => svc.now().toISOString();

  // ----- me -----
  app.get('/me', { preHandler: auth }, (req) => {
    const a = req.auth!;
    const hh = db.select().from(households).where(eq(households.id, a.user.householdId)).get()!;
    const prefs = db.select().from(userPrefs).where(eq(userPrefs.userId, a.user.id)).get();
    const unread = db
      .select({ n: sql<number>`count(*)` })
      .from(notifications)
      .where(and(eq(notifications.userId, a.user.id), isNull(notifications.readAt)))
      .get()!.n;
    return {
      user: {
        ...publicUser(a.user),
        locale: a.user.locale,
        timezone: a.user.timezone,
        hasPin: !!a.user.pinHash,
        appLockMinutes: a.user.appLockMinutes,
        canSeeSensitive: a.user.canSeeSensitive || a.user.role === 'owner',
      },
      household: { id: hh.id, name: hh.name, timezone: hh.timezone, units: hh.units, currency: hh.currency },
      prefs,
      deviceId: a.device.id,
      unlocked: a.unlocked,
      unreadNotifications: unread,
    };
  });

  app.patch('/me', { preHandler: auth }, (req, reply) => {
    const b = z
      .object({
        name: z.string().trim().min(1).max(60).optional(),
        initials: z.string().trim().min(1).max(3).optional(),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        locale: z.string().max(10).optional(),
        timezone: z.string().max(60).nullable().optional(),
        appLockMinutes: z.number().int().min(1).max(240).optional(),
      })
      .safeParse(req.body);
    if (!b.success) return bad(reply, b.error.issues);
    if (Object.keys(b.data).length) db.update(users).set(b.data).where(eq(users.id, req.auth!.user.id)).run();
    return publicUser(db.select().from(users).where(eq(users.id, req.auth!.user.id)).get()!);
  });

  app.get('/me/prefs', { preHandler: auth }, (req) =>
    db.select().from(userPrefs).where(eq(userPrefs.userId, req.auth!.user.id)).get(),
  );
  app.patch('/me/prefs', { preHandler: auth }, (req, reply) => {
    const b = z
      .object({
        quietHoursStart: Hhmm.optional(),
        quietHoursEnd: Hhmm.optional(),
        digestTime: Hhmm.optional(),
        categories: z.partialRecord(z.enum(NOTIFICATION_CATEGORIES), z.boolean()).optional(),
        units: z.record(z.string(), z.string()).optional(),
      })
      .safeParse(req.body);
    if (!b.success) return bad(reply, b.error.issues);
    const cur = db.select().from(userPrefs).where(eq(userPrefs.userId, req.auth!.user.id)).get()!;
    const next = {
      ...b.data,
      categories: { ...cur.categories, ...(b.data.categories ?? {}) },
      units: { ...cur.units, ...(b.data.units ?? {}) },
    };
    return db.update(userPrefs).set(next).where(eq(userPrefs.userId, cur.userId)).returning().get();
  });

  app.post('/me/pin', { preHandler: auth }, async (req, reply) => {
    const b = z
      .object({ pin: z.string().regex(PIN_PATTERN), currentPin: z.string().optional() })
      .safeParse(req.body);
    if (!b.success) return bad(reply, b.error.issues);
    const u = req.auth!.user;
    if (u.pinHash && !(b.data.currentPin && (await verifySecret(u.pinHash, b.data.currentPin)))) {
      return reply.code(401).send({ error: 'pin_wrong', message: 'Your current PIN is not right.' });
    }
    db.update(users).set({ pinHash: await hashSecret(b.data.pin) }).where(eq(users.id, u.id)).run();
    audit(db, nowIso(), u.id, 'pin.set', 'user', u.id);
    return reply.code(204).send();
  });

  app.get('/me/passkeys', { preHandler: auth }, (req) =>
    db
      .select({ id: passkeys.id, deviceLabel: passkeys.deviceLabel, createdAt: passkeys.createdAt })
      .from(passkeys)
      .where(eq(passkeys.userId, req.auth!.user.id))
      .all(),
  );
  app.delete('/me/passkeys/:id', { preHandler: auth }, (req, reply) => {
    const { id } = req.params as { id: string };
    const mine = db.select().from(passkeys).where(eq(passkeys.userId, req.auth!.user.id)).all();
    if (!mine.some((p) => p.id === id)) return missing(reply);
    if (mine.length === 1 && !req.auth!.user.pinHash) {
      return reply.code(409).send({ error: 'last_sign_in', message: 'Set a PIN first: this is your only way to sign in.' });
    }
    db.delete(passkeys).where(eq(passkeys.id, id)).run();
    return reply.code(204).send();
  });

  // ----- notifications and push subscription -----
  app.get('/me/notifications', { preHandler: auth }, (req) =>
    db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.auth!.user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(100)
      .all(),
  );
  app.post('/me/notifications/read', { preHandler: auth }, (req, reply) => {
    db.update(notifications)
      .set({ readAt: nowIso() })
      .where(and(eq(notifications.userId, req.auth!.user.id), isNull(notifications.readAt)))
      .run();
    return reply.code(204).send();
  });
  app.get('/me/push-key', { preHandler: auth }, () => ({ publicKey: svc.config.vapid?.publicKey ?? null }));
  app.put('/me/push', { preHandler: auth }, (req, reply) => {
    const b = z.object({ subscription: z.record(z.string(), z.unknown()).nullable() }).safeParse(req.body);
    if (!b.success) return bad(reply, b.error.issues);
    db.update(devices).set({ pushSubscription: b.data.subscription }).where(eq(devices.id, req.auth!.device.id)).run();
    return reply.code(204).send();
  });

  // ----- household -----
  app.get('/household', { preHandler: auth }, (req) => {
    const hh = db.select().from(households).where(eq(households.id, req.auth!.user.householdId)).get()!;
    return { id: hh.id, name: hh.name, timezone: hh.timezone, units: hh.units, currency: hh.currency };
  });
  app.patch('/household', { preHandler: auth }, (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const b = z
      .object({
        name: z.string().trim().min(1).max(80).optional(),
        timezone: z.string().max(60).nullable().optional(),
        units: z.enum(['km', 'miles']).optional(),
        currency: z.string().regex(/^[A-Z]{3}$/).optional(),
      })
      .safeParse(req.body);
    if (!b.success) return bad(reply, b.error.issues);
    if (Object.keys(b.data).length) {
      db.update(households).set(b.data).where(eq(households.id, req.auth!.user.householdId)).run();
      audit(db, nowIso(), req.auth!.user.id, 'household.update', 'household', req.auth!.user.householdId);
    }
    return db.select().from(households).where(eq(households.id, req.auth!.user.householdId)).get();
  });

  // ----- users -----
  app.get('/users', { preHandler: auth }, (req) => {
    const owner = authorize(req.auth!.actor, 'user:manage');
    return db
      .select()
      .from(users)
      .where(and(eq(users.householdId, req.auth!.user.householdId), inArray(users.status, owner ? ['active', 'deactivated'] : ['active'])))
      .all()
      .map((u) => ({
        ...publicUser(u),
        ...(owner ? { canSeeSensitive: u.canSeeSensitive, deleteRequestedAt: u.deleteRequestedAt } : {}),
      }));
  });

  app.patch('/users/:id', { preHandler: auth }, async (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const { id } = req.params as { id: string };
    const b = z
      .object({
        role: z.enum(ROLES).optional(),
        status: z.enum(['active', 'deactivated']).optional(),
        canSeeSensitive: z.boolean().optional(),
        name: z.string().trim().min(1).max(60).optional(),
      })
      .safeParse(req.body);
    if (!b.success) return bad(reply, b.error.issues);
    const target = db.select().from(users).where(and(eq(users.id, id), eq(users.householdId, req.auth!.user.householdId))).get();
    if (!target) return missing(reply);
    const losingOwner =
      target.role === 'owner' &&
      target.status === 'active' &&
      ((b.data.role !== undefined && b.data.role !== 'owner') || b.data.status === 'deactivated');
    if (losingOwner && activeOwnerCount(svc, target.id) === 0) {
      return reply.code(409).send({
        error: 'last_owner',
        message: 'There must always be one Owner. Make someone else an Owner first.',
      });
    }
    const set: Partial<typeof users.$inferInsert> = { ...b.data };
    if (b.data.status === 'deactivated') set.deactivatedAt = nowIso();
    if (b.data.status === 'active') {
      set.deactivatedAt = null;
      set.deleteRequestedAt = null;
    }
    db.update(users).set(set).where(eq(users.id, id)).run();
    if (b.data.status === 'deactivated' && target.status === 'active') {
      svc.endAllSessions(id);
      await handOverOpenItems(svc, id, req.auth!.user.id);
    }
    audit(db, nowIso(), req.auth!.user.id, 'user.update', 'user', id, { ...b.data });
    return publicUser(db.select().from(users).where(eq(users.id, id)).get()!);
  });

  // Items a user owns that the Owner can see (never private ones), so they can be reassigned.
  app.get('/users/:id/items', { preHandler: auth }, (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const { id } = req.params as { id: string };
    const rows = db
      .select({ id: items.id, title: items.title, type: items.type, visibility: items.visibility })
      .from(items)
      .where(and(eq(items.userId, id), isNull(items.deletedAt), ne(items.visibility, 'private')))
      .all();
    const privateCount = db
      .select({ n: sql<number>`count(*)` })
      .from(items)
      .where(and(eq(items.userId, id), isNull(items.deletedAt), eq(items.visibility, 'private')))
      .get()!.n;
    return { items: rows, privateCount };
  });

  app.post('/users/:id/reassign', { preHandler: auth }, (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const { id } = req.params as { id: string };
    const b = z.object({ toUserId: z.string() }).safeParse(req.body);
    if (!b.success) return bad(reply, b.error.issues);
    const to = db.select().from(users).where(and(eq(users.id, b.data.toUserId), eq(users.status, 'active'))).get();
    if (!to) return missing(reply);
    const r = db
      .update(items)
      .set({ userId: to.id, updatedAt: nowIso(), version: sql`${items.version} + 1` })
      .where(and(eq(items.userId, id), isNull(items.deletedAt), ne(items.visibility, 'private')))
      .run();
    audit(db, nowIso(), req.auth!.user.id, 'user.reassign_items', 'user', id, { to: to.id, count: r.changes });
    return { moved: r.changes };
  });

  app.delete('/users/:id', { preHandler: auth }, (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const { id } = req.params as { id: string };
    const target = db.select().from(users).where(and(eq(users.id, id), eq(users.householdId, req.auth!.user.householdId))).get();
    if (!target) return missing(reply);
    if (target.role === 'owner' && target.status === 'active' && activeOwnerCount(svc, id) === 0) {
      return reply.code(409).send({ error: 'last_owner', message: 'The last Owner cannot be removed.' });
    }
    const remaining = db
      .select({ n: sql<number>`count(*)` })
      .from(items)
      .where(and(eq(items.userId, id), isNull(items.deletedAt), isNull(items.archivedAt), ne(items.visibility, 'private')))
      .get()!.n;
    if (remaining > 0) {
      return reply.code(409).send({
        error: 'items_remain',
        message: `${target.name} still owns ${remaining} shared item(s). Reassign or archive them first.`,
        remaining,
      });
    }
    const now = svc.now();
    db.update(users)
      .set({ status: 'deactivated', deactivatedAt: target.deactivatedAt ?? now.toISOString(), deleteRequestedAt: now.toISOString() })
      .where(eq(users.id, id))
      .run();
    svc.endAllSessions(id);
    const purgeAt = new Date(now.getTime() + PURGE_GRACE_MS).toISOString();
    audit(db, now.toISOString(), req.auth!.user.id, 'user.delete', 'user', id, { purgeAt });
    return reply.code(202).send({
      purgeAt,
      message: `${target.name}'s private items will be removed on ${purgeAt.slice(0, 10)}. Reactivate them before then to keep them.`,
    });
  });
}

export const PURGE_GRACE_MS = 30 * 86_400_000;

/** A deactivated person's open assigned items go to the Owner who deactivated them, with a notice. */
async function handOverOpenItems(svc: AuthService, userId: string, ownerId: string): Promise<void> {
  const { db } = svc;
  const open = db
    .select({ id: items.id, status: items.status })
    .from(items)
    .where(and(eq(items.assigneeId, userId), isNull(items.deletedAt), isNull(items.archivedAt)))
    .all()
    .filter((i) => i.status !== 'done');
  if (!open.length) return;
  const nowIso = svc.now().toISOString();
  db.update(items)
    .set({ assigneeId: ownerId, updatedAt: nowIso, version: sql`${items.version} + 1` })
    .where(inArray(items.id, open.map((o) => o.id)))
    .run();
  await notify(db, svc.push, svc.now(), svc.config.timezone, {
    userId: ownerId,
    kind: 'handover',
    category: 'assigned',
    title: `${open.length} open item(s) moved to you`,
    body: 'Their assignee was deactivated.',
  });
}

export { handOverOpenItems };
