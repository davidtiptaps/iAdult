import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod';
import { Id, ItemCreate, searchAll, ItemUpdate, type Clock, type Item } from '@iadult/shared';
import { authorize, canSeeItem, type ItemResource } from '../auth/permissions.js';
import { AuthService, requireAuth, toActor, type Auth } from '../auth/service.js';
import type { Config } from '../config.js';
import { accessTombstones, itemAccess, items, users } from '../db/schema.js';
import { audit } from '../services/audit.js';
import { effectiveAssignee } from '../services/assignment.js';
import { notify } from '../services/notifications.js';
import { checkCustom, openCustom, sealCustom, secretFieldIds } from '../services/secrets.js';

type Row = typeof items.$inferSelect;

const ListQuery = z.object({
  type: z.string().min(1).optional(),
  tag: z.string().min(1).optional(),
  status: z.string().min(1).optional(),
});
const IdParams = z.object({ id: Id });

const bad = (reply: FastifyReply, error: z.ZodError) =>
  reply.code(400).send({ error: 'Bad Request', issues: error.issues });
/** Used for missing items AND for items the caller may not see, so private items never leak. */
const notFound = (reply: FastifyReply) => reply.code(404).send({ error: 'Not Found' });
const forbidden = (reply: FastifyReply) =>
  reply.code(403).send({ error: 'forbidden', message: 'You do not have permission to do that.' });

export function itemRoutes(
  app: FastifyInstance,
  svc: AuthService,
  config: Config,
  clock: Clock,
): void {
  const { db } = svc;
  const auth = requireAuth(svc);
  const activeIds = () =>
    new Set(db.select({ id: users.id }).from(users).where(eq(users.status, 'active')).all().map((u) => u.id));

  function sharedWithOf(itemId: string) {
    return db
      .select({ userId: itemAccess.userId, level: itemAccess.level })
      .from(itemAccess)
      .where(eq(itemAccess.itemId, itemId))
      .all() as Array<{ userId: string; level: 'view' | 'edit' }>;
  }

  function toItem(row: Row, shared: ReturnType<typeof sharedWithOf>, now: Date, active: Set<string>): Item {
    return {
      ...row,
      custom: openCustom(row.custom, config.filesKey),
      ownerId: row.userId,
      assigneeId: effectiveAssignee(row.assigneeId, row.rotation, now, (id) => active.has(id)),
      rotation: row.rotation ?? null,
      sharedWith: shared,
    } as Item;
  }

  const resourceOf = (row: Row, shared: ReturnType<typeof sharedWithOf>, now: Date, active: Set<string>): ItemResource => ({
    ownerId: row.userId,
    visibility: row.visibility as ItemResource['visibility'],
    sensitive: row.sensitive,
    assigneeId: effectiveAssignee(row.assigneeId, row.rotation, now, (id) => active.has(id)),
    sharedWith: shared,
  });

  /** The item if it exists in this household and the caller may see it; otherwise null (404). */
  function load(a: Auth, id: string, includeDeleted = false) {
    const row = db
      .select()
      .from(items)
      .where(and(eq(items.id, id), eq(items.householdId, a.user.householdId), includeDeleted ? undefined : isNull(items.deletedAt)))
      .get();
    if (!row) return null;
    const shared = sharedWithOf(id);
    const now = clock.now();
    const active = activeIds();
    const res = resourceOf(row, shared, now, active);
    if (!canSeeItem(a.actor, res)) return null;
    return { row, shared, res, now, active };
  }

  /** Everyone in the household who currently has no access, used to write tombstones. */
  function whoCanSee(row: Row, shared: ReturnType<typeof sharedWithOf>, now: Date, active: Set<string>): Set<string> {
    const res = resourceOf(row, shared, now, active);
    const out = new Set<string>();
    for (const u of db.select().from(users).where(and(eq(users.householdId, row.householdId), eq(users.status, 'active'))).all()) {
      if (canSeeItem(toActor(u), res)) out.add(u.id);
    }
    return out;
  }

  const checkAssignees = (a: Auth, ids: Array<string | null | undefined>): boolean => {
    const real = ids.filter((x): x is string => !!x);
    if (!real.length) return true;
    const found = db
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.id, real), eq(users.status, 'active'), eq(users.householdId, a.user.householdId)))
      .all();
    return found.length === new Set(real).size;
  };

  app.get('/items', { preHandler: auth }, (req, reply) => {
    const q = ListQuery.safeParse(req.query);
    if (!q.success) return bad(reply, q.error);
    const a = req.auth!;
    const conds = [eq(items.householdId, a.user.householdId), isNull(items.deletedAt)];
    if (q.data.type) conds.push(eq(items.type, q.data.type));
    if (q.data.status) conds.push(eq(items.status, q.data.status));
    if (q.data.tag) conds.push(sql`exists (select 1 from json_each(${items.tags}) where value = ${q.data.tag})`);
    const rows = db.select().from(items).where(and(...conds)).orderBy(items.createdAt).all();
    return visibleRows(a, rows).map(({ row, shared, now, active }) => toItem(row, shared, now, active));
  });

  // Search runs only over rows the caller may see, so private and sensitive items never appear.
  app.get('/search', { preHandler: auth }, (req, reply) => {
    const q = z
      .object({ q: z.string().max(200).default(''), type: z.string().optional() })
      .safeParse(req.query);
    if (!q.success) return bad(reply, q.error);
    const a = req.auth!;
    const rows = db
      .select()
      .from(items)
      .where(and(eq(items.householdId, a.user.householdId), isNull(items.deletedAt)))
      .all();
    const visible = visibleRows(a, rows).map(({ row, shared, now, active }) => toItem(row, shared, now, active));
    return searchAll(visible, q.data.q, { types: q.data.type ? q.data.type.split(',') : [] })
      .slice(0, 50)
      .map((h) => h.item);
  });

  function visibleRows(a: Auth, rows: Row[]) {
    const now = clock.now();
    const active = activeIds();
    const sharedAll = new Map<string, ReturnType<typeof sharedWithOf>>();
    for (const r of db.select().from(itemAccess).all()) {
      const l = sharedAll.get(r.itemId) ?? [];
      l.push({ userId: r.userId, level: r.level as 'view' | 'edit' });
      sharedAll.set(r.itemId, l);
    }
    const out: Array<{ row: Row; shared: ReturnType<typeof sharedWithOf>; now: Date; active: Set<string> }> = [];
    for (const row of rows) {
      const shared = sharedAll.get(row.id) ?? [];
      if (canSeeItem(a.actor, resourceOf(row, shared, now, active))) out.push({ row, shared, now, active });
    }
    return out;
  }

  // Sync-shaped: only rows the caller may see, plus tombstones for rows they lost access to.
  app.get('/items/changes', { preHandler: auth }, (req) => {
    const since = String((req.query as { since?: string }).since ?? '');
    const a = req.auth!;
    const rows = db
      .select()
      .from(items)
      .where(and(eq(items.householdId, a.user.householdId), since ? gt(items.updatedAt, since) : undefined))
      .all();
    const changed = visibleRows(a, rows).map(({ row, shared, now, active }) => toItem(row, shared, now, active));
    const removedIds = db
      .select({ itemId: accessTombstones.itemId })
      .from(accessTombstones)
      .where(and(eq(accessTombstones.userId, a.user.id), since ? gt(accessTombstones.at, since) : undefined))
      .all()
      .map((t) => t.itemId)
      // Anything the user can see again is not removed.
      .filter((id) => !changed.some((c) => c.id === id));
    return { items: changed, removedIds };
  });

  app.get('/items/:id', { preHandler: auth }, (req, reply) => {
    const p = IdParams.safeParse(req.params);
    if (!p.success) return bad(reply, p.error);
    const l = load(req.auth!, p.data.id);
    return l ? toItem(l.row, l.shared, l.now, l.active) : notFound(reply);
  });

  app.post('/items', { preHandler: auth }, async (req, reply) => {
    const b = ItemCreate.safeParse(req.body);
    if (!b.success) return bad(reply, b.error);
    const a = req.auth!;
    if (!authorize(a.actor, 'item:create')) return forbidden(reply);
    if (b.data.visibility !== 'household' && !authorize(a.actor, 'item:markPrivate')) return forbidden(reply);
    if (!checkAssignees(a, [b.data.assigneeId, ...b.data.watcherIds, ...(b.data.rotation?.userIds ?? []), ...b.data.sharedWith.map((s) => s.userId)])) {
      return reply.code(400).send({ error: 'unknown_person', message: 'That person is not in this household.' });
    }
    const customErr = checkCustom(db, a.user.householdId, b.data.type, b.data.custom, false);
    if (customErr) return reply.code(400).send({ error: 'invalid_custom_field', message: customErr });
    const now = clock.now().toISOString();
    const id = b.data.id ?? uuidv7();
    if (db.select({ id: items.id }).from(items).where(eq(items.id, id)).get()) {
      return reply.code(409).send({ error: 'Conflict' });
    }
    const row = db
      .insert(items)
      .values({
        id,
        householdId: a.user.householdId,
        userId: a.user.id,
        type: b.data.type,
        title: b.data.title,
        notes: b.data.notes ?? null,
        tags: b.data.tags,
        status: b.data.status ?? null,
        data: b.data.data,
        custom: sealCustom(b.data.custom, secretFieldIds(db, a.user.householdId), config.filesKey) as typeof b.data.custom,
        pinned: b.data.pinned,
        createdAt: now,
        updatedAt: now,
        version: 1,
        deviceId: a.device.id,
        visibility: b.data.visibility,
        sensitive: b.data.sensitive,
        assigneeId: b.data.assigneeId ?? null,
        watcherIds: b.data.watcherIds,
        rotation: b.data.rotation ?? null,
        editedBy: a.user.id,
      })
      .returning()
      .get();
    if (b.data.visibility === 'shared') {
      for (const s of b.data.sharedWith) {
        db.insert(itemAccess).values({ itemId: id, userId: s.userId, level: s.level }).onConflictDoNothing().run();
      }
    }
    const shared = sharedWithOf(id);
    await announceAssignment(a, row, null, shared);
    return reply.code(201).send(toItem(row, shared, clock.now(), activeIds()));
  });

  /** Tells the new assignee (and the previous one, when reassigned). Private titles are never sent to others. */
  async function announceAssignment(a: Auth, row: Row, previous: string | null, shared: ReturnType<typeof sharedWithOf>) {
    const active = activeIds();
    const now = clock.now();
    const to = effectiveAssignee(row.assigneeId, row.rotation, now, (id) => active.has(id));
    if (!to || to === previous) return;
    const canRecipientSee = (uid: string) => {
      const u = db.select().from(users).where(eq(users.id, uid)).get();
      return !!u && canSeeItem(toActor(u), resourceOf(row, shared, now, active));
    };
    if (to !== a.user.id) {
      await notify(db, svc.push, now, svc.config.timezone, {
        userId: to,
        kind: 'assigned',
        category: 'assigned',
        title: canRecipientSee(to) ? `${a.user.name} assigned you: ${row.title}` : `${a.user.name} assigned you something`,
        itemId: row.id,
        data: { itemId: row.id, by: a.user.id },
      });
    }
    if (previous && previous !== a.user.id && previous !== to) {
      await notify(db, svc.push, now, svc.config.timezone, {
        userId: previous,
        kind: 'reassigned',
        category: 'assigned',
        title: canRecipientSee(previous) ? `${row.title} was reassigned` : 'An item was reassigned',
        itemId: row.id,
        data: { itemId: row.id, by: a.user.id },
      });
    }
  }

  app.patch('/items/:id', { preHandler: auth }, async (req, reply) => {
    const p = IdParams.safeParse(req.params);
    if (!p.success) return bad(reply, p.error);
    const b = ItemUpdate.safeParse(req.body);
    if (!b.success) return bad(reply, b.error);
    const a = req.auth!;
    const l = load(a, p.data.id);
    if (!l) return notFound(reply);
    if (!authorize(a.actor, 'item:edit', l.res)) return forbidden(reply);
    const ownerOnly = b.data.visibility !== undefined || b.data.sensitive !== undefined || b.data.sharedWith !== undefined;
    if (ownerOnly && l.row.userId !== a.user.id) {
      return reply.code(403).send({ error: 'forbidden', message: 'Only the person who owns an item can change who sees it.' });
    }
    if (b.data.visibility && b.data.visibility !== 'household' && !authorize(a.actor, 'item:markPrivate')) return forbidden(reply);
    if (!checkAssignees(a, [b.data.assigneeId, ...(b.data.watcherIds ?? []), ...(b.data.rotation?.userIds ?? []), ...(b.data.sharedWith ?? []).map((s) => s.userId)])) {
      return reply.code(400).send({ error: 'unknown_person', message: 'That person is not in this household.' });
    }
    const before = whoCanSee(l.row, l.shared, l.now, l.active);
    const prevAssignee = l.res.assigneeId ?? null;
    const { sharedWith, ...rest } = b.data;
    if (rest.custom) {
      const customErr = checkCustom(db, a.user.householdId, l.row.type, rest.custom, false);
      if (customErr) return reply.code(400).send({ error: 'invalid_custom_field', message: customErr });
    }
    if (rest.custom) rest.custom = sealCustom(rest.custom, secretFieldIds(db, a.user.householdId), config.filesKey) as typeof rest.custom;
    const nowIso = clock.now().toISOString();
    const row = db
      .update(items)
      .set({ ...rest, updatedAt: nowIso, version: sql`${items.version} + 1`, deviceId: a.device.id, editedBy: a.user.id })
      .where(eq(items.id, l.row.id))
      .returning()
      .get();
    if (sharedWith !== undefined || b.data.visibility !== undefined) {
      db.delete(itemAccess).where(eq(itemAccess.itemId, row.id)).run();
      if (row.visibility === 'shared') {
        for (const s of sharedWith ?? l.shared) {
          db.insert(itemAccess).values({ itemId: row.id, userId: s.userId, level: s.level }).onConflictDoNothing().run();
        }
      }
    }
    const shared = sharedWithOf(row.id);
    const after = whoCanSee(row, shared, clock.now(), l.active);
    for (const uid of before) {
      if (!after.has(uid)) db.insert(accessTombstones).values({ id: uuidv7(), itemId: row.id, userId: uid, at: nowIso }).run();
    }
    if (row.visibility !== l.row.visibility) {
      audit(db, nowIso, a.user.id, 'item.visibility', 'item', row.id, { from: l.row.visibility, to: row.visibility });
    }
    if (b.data.assigneeId !== undefined || b.data.rotation !== undefined) {
      await announceAssignment(a, row, prevAssignee, shared);
    }
    return toItem(row, shared, clock.now(), l.active);
  });

  app.post('/items/:id/complete', { preHandler: auth }, (req, reply) => {
    const p = IdParams.safeParse(req.params);
    if (!p.success) return bad(reply, p.error);
    const done = z.object({ done: z.boolean().default(true) }).safeParse(req.body ?? {});
    if (!done.success) return bad(reply, done.error);
    const a = req.auth!;
    const l = load(a, p.data.id);
    if (!l) return notFound(reply);
    if (!authorize(a.actor, 'item:complete', l.res)) return forbidden(reply);
    const row = db
      .update(items)
      .set({
        status: done.data.done ? 'done' : 'open',
        updatedAt: clock.now().toISOString(),
        version: sql`${items.version} + 1`,
        deviceId: a.device.id,
        editedBy: a.user.id,
      })
      .where(eq(items.id, l.row.id))
      .returning()
      .get();
    return toItem(row, l.shared, clock.now(), l.active);
  });

  app.delete('/items/:id', { preHandler: auth }, (req, reply) => {
    const p = IdParams.safeParse(req.params);
    if (!p.success) return bad(reply, p.error);
    const a = req.auth!;
    const l = load(a, p.data.id);
    if (!l) return notFound(reply);
    if (!authorize(a.actor, 'item:delete', l.res)) return forbidden(reply);
    const now = clock.now().toISOString();
    db.update(items)
      .set({ deletedAt: now, updatedAt: now, version: sql`${items.version} + 1`, deviceId: a.device.id, editedBy: a.user.id })
      .where(eq(items.id, l.row.id))
      .run();
    return reply.code(204).send();
  });
}
