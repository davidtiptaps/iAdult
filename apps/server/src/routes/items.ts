import { and, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod';
import { Id, ItemCreate, ItemUpdate, type Clock, type Item } from '@iadult/shared';
import type { Config } from '../config.js';
import type { Db } from '../db/client.js';
import { items } from '../db/schema.js';

type Row = typeof items.$inferSelect;

const ListQuery = z.object({
  type: z.string().min(1).optional(),
  tag: z.string().min(1).optional(),
  status: z.string().min(1).optional(),
});
const IdParams = z.object({ id: Id });

function toItem(row: Row): Item {
  return row as Item;
}

function bad(reply: FastifyReply, error: z.ZodError) {
  return reply.code(400).send({ error: 'Bad Request', issues: error.issues });
}

function notFound(reply: FastifyReply) {
  return reply.code(404).send({ error: 'Not Found' });
}

// TODO (doc 04): replace the fixed household with the authenticated user's household.
export function itemRoutes(app: FastifyInstance, db: Db, config: Config, clock: Clock): void {
  const scope = (id: string) =>
    and(eq(items.id, id), eq(items.householdId, config.householdId), isNull(items.deletedAt));

  app.get('/items', (req, reply) => {
    const q = ListQuery.safeParse(req.query);
    if (!q.success) return bad(reply, q.error);
    const conds = [eq(items.householdId, config.householdId), isNull(items.deletedAt)];
    if (q.data.type) conds.push(eq(items.type, q.data.type));
    if (q.data.status) conds.push(eq(items.status, q.data.status));
    if (q.data.tag) {
      conds.push(sql`exists (select 1 from json_each(${items.tags}) where value = ${q.data.tag})`);
    }
    return db
      .select()
      .from(items)
      .where(and(...conds))
      .orderBy(items.createdAt)
      .all()
      .map(toItem);
  });

  app.get('/items/:id', (req, reply) => {
    const p = IdParams.safeParse(req.params);
    if (!p.success) return bad(reply, p.error);
    const row = db.select().from(items).where(scope(p.data.id)).get();
    return row ? toItem(row) : notFound(reply);
  });

  app.post('/items', (req, reply) => {
    const b = ItemCreate.safeParse(req.body);
    if (!b.success) return bad(reply, b.error);
    const now = clock.now().toISOString();
    const id = b.data.id ?? uuidv7();
    if (db.select({ id: items.id }).from(items).where(eq(items.id, id)).get()) {
      return reply.code(409).send({ error: 'Conflict' });
    }
    const row = db
      .insert(items)
      .values({
        id,
        householdId: config.householdId,
        userId: config.userId,
        type: b.data.type,
        title: b.data.title,
        notes: b.data.notes ?? null,
        tags: b.data.tags,
        status: b.data.status ?? null,
        data: b.data.data,
        custom: b.data.custom,
        pinned: b.data.pinned,
        createdAt: now,
        updatedAt: now,
        version: 1,
        deviceId: config.serverDeviceId,
      })
      .returning()
      .get();
    return reply.code(201).send(toItem(row));
  });

  app.patch('/items/:id', (req, reply) => {
    const p = IdParams.safeParse(req.params);
    if (!p.success) return bad(reply, p.error);
    const b = ItemUpdate.safeParse(req.body);
    if (!b.success) return bad(reply, b.error);
    const row = db
      .update(items)
      .set({
        ...b.data,
        updatedAt: clock.now().toISOString(),
        version: sql`${items.version} + 1`,
        deviceId: config.serverDeviceId,
      })
      .where(scope(p.data.id))
      .returning()
      .get();
    return row ? toItem(row) : notFound(reply);
  });

  app.delete('/items/:id', (req, reply) => {
    const p = IdParams.safeParse(req.params);
    if (!p.success) return bad(reply, p.error);
    const now = clock.now().toISOString();
    const row = db
      .update(items)
      .set({
        deletedAt: now,
        updatedAt: now,
        version: sql`${items.version} + 1`,
        deviceId: config.serverDeviceId,
      })
      .where(scope(p.data.id))
      .returning({ id: items.id })
      .get();
    return row ? reply.code(204).send() : notFound(reply);
  });
}
