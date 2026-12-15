import { and, desc, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { authorize } from '../auth/permissions.js';
import { AuthService, requireAuth } from '../auth/service.js';
import { devices, users } from '../db/schema.js';

export function deviceRoutes(app: FastifyInstance, svc: AuthService): void {
  const { db } = svc;
  const auth = requireAuth(svc);

  app.get('/me/devices', { preHandler: auth }, (req) =>
    db
      .select()
      .from(devices)
      .where(and(eq(devices.userId, req.auth!.user.id), isNull(devices.revokedAt)))
      .orderBy(desc(devices.lastSeenAt))
      .all()
      .map((d) => ({
        id: d.id,
        label: d.label,
        lastSeenAt: d.lastSeenAt,
        thisDevice: d.id === req.auth!.device.id,
        push: !!d.pushSubscription,
      })),
  );

  // Any user signs out their own devices; the Owner can sign out anyone's.
  app.delete('/me/devices/:id', { preHandler: auth }, (req, reply) => {
    const { id } = req.params as { id: string };
    const d = db.select().from(devices).where(eq(devices.id, id)).get();
    const owner = authorize(req.auth!.actor, 'user:manage');
    if (!d || (d.userId !== req.auth!.user.id && !owner)) return reply.code(404).send({ error: 'Not Found' });
    svc.revokeDevice(id, req.auth!.user.id);
    if (d.id === req.auth!.device.id) svc.clearCookies(req, reply);
    return reply.code(204).send();
  });

  app.get('/devices', { preHandler: auth }, (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) {
      return reply.code(403).send({ error: 'forbidden', message: 'Only the Owner can see every device.' });
    }
    return db
      .select({ d: devices, name: users.name })
      .from(devices)
      .innerJoin(users, eq(users.id, devices.userId))
      .where(isNull(devices.revokedAt))
      .orderBy(desc(devices.lastSeenAt))
      .all()
      .map(({ d, name }) => ({ id: d.id, userId: d.userId, userName: name, label: d.label, lastSeenAt: d.lastSeenAt }));
  });
}
