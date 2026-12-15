import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { completeReminder, Id, snoozeReminder, type Clock } from '@iadult/shared';
import { AuthService, requireAuth } from '../auth/service.js';
import { items } from '../db/schema.js';
import { localDate } from '../services/reminders.js';

const Body = z.object({ action: z.enum(['done', 'snooze1d', 'snooze1w']) });

/**
 * The Done and Snooze buttons on a notification. The change goes through the normal item routes
 * (PATCH), so the same permission and visibility rules apply as for an edit in the app.
 */
export function reminderActionRoutes(app: FastifyInstance, svc: AuthService, clock: Clock): void {
  const auth = requireAuth(svc);
  app.post('/items/:id/reminder-action', { preHandler: auth }, async (req, reply) => {
    const p = z.object({ id: Id }).safeParse(req.params);
    const b = Body.safeParse(req.body);
    if (!p.success || !b.success) return reply.code(400).send({ error: 'Bad Request' });
    const row = svc.db.select().from(items).where(eq(items.id, p.data.id)).get();
    if (!row || row.householdId !== req.auth!.user.householdId) return reply.code(404).send({ error: 'Not Found' });
    const today = localDate(clock.now(), svc.config.timezone);
    const patch =
      b.data.action === 'done'
        ? completeReminder(row.data, today)
        : { data: snoozeReminder(row.data, today, b.data.action === 'snooze1d' ? 1 : 7) };
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    for (const h of ['cookie', 'user-agent', 'x-api-version']) {
      const v = req.headers[h];
      if (typeof v === 'string') headers[h] = v;
    }
    const res = await app.inject({ method: 'PATCH', url: `/api/items/${p.data.id}`, headers, payload: patch as never });
    return reply.code(res.statusCode).send(res.json());
  });
}
