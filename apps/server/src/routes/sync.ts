import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { ItemCreate, ItemUpdate, SyncPushRequest, compareHlc, type Clock, type SyncMutation, type SyncResult } from '@iadult/shared';
import { AuthService, requireAuth } from '../auth/service.js';
import { items, syncMutations } from '../db/schema.js';

/** Fields a client may change with an update (everything in ItemUpdate). */
const UPDATE_FIELDS = Object.keys(ItemUpdate.shape);
/** The pull cursor trails "now" by this much so writes in the same millisecond are never missed. */
const CURSOR_OVERLAP_MS = 2000;

/**
 * Sync endpoints. Each mutation is applied through the normal /items routes (via inject) so the
 * role, visibility and sensitivity rules are exactly the same as for an online edit. On top of that
 * this adds idempotency (client mutation id) and field-level last-write-wins (hybrid logical clocks).
 */
export function syncRoutes(app: FastifyInstance, svc: AuthService, clock: Clock): void {
  const { db } = svc;
  const auth = requireAuth(svc);

  app.post('/sync/push', { preHandler: auth }, async (req, reply) => {
    const body = SyncPushRequest.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'Bad Request', issues: body.error.issues });
    const a = req.auth!;
    const forward: Record<string, string> = {};
    for (const h of ['cookie', 'user-agent', 'x-api-version']) {
      const v = req.headers[h];
      if (typeof v === 'string') forward[h] = v;
    }
    const call = (method: 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown) =>
      app.inject({
        method,
        url: `/api${url}`,
        headers: payload === undefined ? forward : { ...forward, 'content-type': 'application/json' },
        payload: payload as never,
      });

    const results: SyncResult[] = [];
    for (const m of body.data.mutations) {
      const seen = db.select().from(syncMutations).where(eq(syncMutations.id, m.mutationId)).get();
      if (seen) {
        results.push({ mutationId: m.mutationId, status: seen.status as SyncResult['status'], reason: seen.reason ?? undefined });
        continue;
      }
      const r = await applyOne(m);
      db.insert(syncMutations)
        .values({ id: m.mutationId, userId: a.user.id, status: r.status, reason: r.reason ?? null, at: clock.now().toISOString() })
        .run();
      results.push(r);
    }
    return { results, cursor: cursor() };

    async function applyOne(m: SyncMutation): Promise<SyncResult> {
      const rejected = (reason: string): SyncResult => ({ mutationId: m.mutationId, status: 'rejected', reason });
      const ok: SyncResult = { mutationId: m.mutationId, status: 'accepted' };
      const row = db.select().from(items).where(eq(items.id, m.itemId)).get();
      const visibleToMe = row && row.householdId === a.user.householdId;

      if (m.op === 'delete') {
        if (!visibleToMe) return rejected('not_found');
        const res = await call('DELETE', `/items/${m.itemId}`);
        // Already deleted counts as done.
        return res.statusCode === 204 || res.statusCode === 404 ? ok : rejected(reasonOf(res.statusCode));
      }

      const fields = m.fields ?? {};
      if (!visibleToMe) {
        if (m.op === 'update') return rejected('not_found');
        const parsed = ItemCreate.safeParse({ ...fields, id: m.itemId });
        if (!parsed.success) return rejected('invalid');
        const res = await call('POST', '/items', parsed.data);
        if (res.statusCode !== 201) return rejected(reasonOf(res.statusCode));
        stampClocks(m.itemId, Object.keys(fields), m.hlc);
        return ok;
      }
      // Update (or a retried create): per field, only newer clocks win.
      const clocks = row.fieldClocks ?? {};
      const patch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) {
        if (!UPDATE_FIELDS.includes(k)) continue;
        const have = clocks[k];
        if (!have || compareHlc(m.hlc, have) > 0) patch[k] = v;
      }
      if (Object.keys(patch).length === 0) return ok;
      const parsed = ItemUpdate.safeParse(patch);
      if (!parsed.success) return rejected('invalid');
      const res = await call('PATCH', `/items/${m.itemId}`, parsed.data);
      if (res.statusCode !== 200) return rejected(reasonOf(res.statusCode));
      stampClocks(m.itemId, Object.keys(patch), m.hlc);
      return ok;
    }
  });

  function stampClocks(itemId: string, fields: string[], hlc: string) {
    const row = db.select({ c: items.fieldClocks }).from(items).where(eq(items.id, itemId)).get();
    if (!row) return;
    const next = { ...(row.c ?? {}) };
    for (const f of fields) next[f] = hlc;
    db.update(items).set({ fieldClocks: next }).where(eq(items.id, itemId)).run();
  }

  const reasonOf = (status: number) =>
    status === 403 ? 'forbidden' : status === 404 ? 'not_found' : status === 400 ? 'invalid' : status === 409 ? 'conflict' : 'error';

  const cursor = () => new Date(clock.now().getTime() - CURSOR_OVERLAP_MS).toISOString();

  /** Same visibility rules and tombstones as /items/changes, plus a new cursor. */
  app.get('/sync/pull', { preHandler: auth }, async (req, reply) => {
    const since = String((req.query as { since?: string }).since ?? '');
    const next = cursor();
    const headers: Record<string, string> = {};
    for (const h of ['cookie', 'user-agent', 'x-api-version']) {
      const v = req.headers[h];
      if (typeof v === 'string') headers[h] = v;
    }
    const res = await app.inject({ method: 'GET', url: `/api/items/changes?since=${encodeURIComponent(since)}`, headers });
    if (res.statusCode !== 200) return reply.code(res.statusCode).send(res.json());
    return { ...(res.json() as object), cursor: next };
  });
}
