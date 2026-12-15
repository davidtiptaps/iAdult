import { and, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod';
import { Id, type Clock } from '@iadult/shared';
import { authorize, canSeeItem, canSeeSensitive, type ItemResource } from '../auth/permissions.js';
import { AuthService, requireAuth, type Auth } from '../auth/service.js';
import type { Config } from '../config.js';
import { files, itemAccess, items } from '../db/schema.js';
import { getThumbnail, readBytes, storeBytes } from '../services/files.js';

/** What may be uploaded and how it is served back. Anything else is stored and served as a download only. */
const INLINE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']);
const UPLOAD_TYPES = [...INLINE_TYPES, 'image/heic', 'image/heif', 'application/octet-stream', 'text/plain'];

const UploadQuery = z.object({ name: z.string().min(1).max(200), sensitive: z.enum(['0', '1']).optional() });
const safeName = (n: string) =>
  [...n].map((c) => (c.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(c) ? '_' : c)).join('').slice(0, 200);

export function fileRoutes(app: FastifyInstance, svc: AuthService, config: Config, clock: Clock): void {
  const { db } = svc;
  const auth = requireAuth(svc);

  // Raw bytes in the request body; the parser only exists inside this plugin so JSON routes are untouched.
  void app.register((scope, _opts, done) => {
    scope.addContentTypeParser(UPLOAD_TYPES, { parseAs: 'buffer', bodyLimit: config.maxUploadMb * 1024 * 1024 }, (_req, body, next) => next(null, body));

    scope.post('/files', { preHandler: auth, bodyLimit: config.maxUploadMb * 1024 * 1024 }, (req, reply) => {
      const a = req.auth!;
      if (!authorize(a.actor, 'item:create')) return reply.code(403).send({ error: 'forbidden', message: 'You do not have permission to do that.' });
      const q = UploadQuery.safeParse(req.query);
      if (!q.success) return reply.code(400).send({ error: 'Bad Request', issues: q.error.issues });
      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || body.length === 0) return reply.code(400).send({ error: 'empty_file', message: 'That file is empty.' });
      const mime = (req.headers['content-type'] ?? 'application/octet-stream').split(';')[0]!.trim();
      const sensitive = q.data.sensitive === '1';
      if (sensitive && !(a.actor.role === 'owner' || canSeeSensitive(a.actor))) {
        return reply.code(403).send({ error: 'forbidden', message: 'You cannot add sensitive documents.' });
      }
      const stored = storeBytes(config.dataDir, config.filesKey, body, sensitive);
      const id = uuidv7();
      db.insert(files)
        .values({
          id,
          householdId: a.user.householdId,
          uploaderId: a.user.id,
          name: safeName(q.data.name),
          mime,
          size: stored.size,
          contentHash: stored.contentHash,
          storedHash: stored.storedHash,
          sensitive,
          createdAt: clock.now().toISOString(),
        })
        .run();
      return reply.code(201).send({ id, name: safeName(q.data.name), mime, size: stored.size, sensitive });
    });
    done();
  });

  /** May this person open the file? The uploader always may; otherwise it must hang off an item they can see. */
  function canOpen(a: Auth, row: typeof files.$inferSelect): boolean {
    if (row.householdId !== a.user.householdId) return false;
    if (row.uploaderId === a.user.id) return true;
    const holders = db
      .select()
      .from(items)
      .where(
        and(
          eq(items.householdId, a.user.householdId),
          sql`${items.deletedAt} is null`,
          sql`exists (select 1 from json_each(json_extract(${items.data}, '$.fileIds')) where value = ${row.id})`,
        ),
      )
      .all();
    return holders.some((it) => {
      const shared = db.select({ userId: itemAccess.userId, level: itemAccess.level }).from(itemAccess).where(eq(itemAccess.itemId, it.id)).all();
      const res: ItemResource = {
        ownerId: it.userId,
        visibility: it.visibility as ItemResource['visibility'],
        sensitive: it.sensitive,
        sharedWith: shared as ItemResource['sharedWith'],
      };
      return canSeeItem(a.actor, res);
    });
  }

  app.get('/files/:id/thumb', { preHandler: auth }, async (req, reply) => {
    const p = z.object({ id: Id }).safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'Not Found' });
    const row = db.select().from(files).where(eq(files.id, p.data.id)).get();
    if (!row || !canOpen(req.auth!, row)) return reply.code(404).send({ error: 'Not Found' });
    const thumb = await getThumbnail(config.dataDir, config.filesKey, row.storedHash, row.mime, row.sensitive);
    if (!thumb) return reply.code(404).send({ error: 'Not Found' });
    return reply.header('content-type', 'image/jpeg').header('x-content-type-options', 'nosniff').header('cache-control', 'private, max-age=86400').send(thumb);
  });

  app.get('/files/:id', { preHandler: auth }, (req, reply) => {
    const p = z.object({ id: Id }).safeParse(req.params);
    if (!p.success) return reply.code(404).send({ error: 'Not Found' });
    const a = req.auth!;
    const row = db.select().from(files).where(eq(files.id, p.data.id)).get();
    // Missing, other household, or not allowed to see: all look the same.
    if (!row || !canOpen(a, row)) return reply.code(404).send({ error: 'Not Found' });
    if (row.sensitive) {
      const mine = row.uploaderId === a.user.id;
      if (!mine && !canSeeSensitive(a.actor)) return reply.code(404).send({ error: 'Not Found' });
      if (!a.unlocked) return reply.code(403).send({ error: 'locked', message: 'Unlock with Face ID or your PIN to open this document.' });
    }
    const bytes = readBytes(config.dataDir, config.filesKey, row.storedHash, row.sensitive);
    if (!bytes) return reply.code(404).send({ error: 'Not Found' });
    const inline = INLINE_TYPES.has(row.mime);
    return reply
      .header('content-type', inline ? row.mime : 'application/octet-stream')
      .header('content-disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(row.name)}`)
      .header('x-content-type-options', 'nosniff')
      .header('content-security-policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox")
      .header('cache-control', row.sensitive ? 'private, no-store' : 'private, max-age=3600')
      .send(bytes);
  });
}
