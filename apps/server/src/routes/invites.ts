import { and, desc, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { authorize, ROLES } from '../auth/permissions.js';
import {
  generateRecoveryCode,
  hashSecret,
  normalizeRecoveryCode,
  PIN_PATTERN,
  randomToken,
  sha256,
} from '../auth/secrets.js';
import { AuthService, requireAuth } from '../auth/service.js';
import { registrationOptions, storePasskey, verifyRegistration } from '../auth/webauthn.js';
import { households, invites, users } from '../db/schema.js';
import { audit } from '../services/audit.js';
import { baseUrl, INVITE_TOKEN_MS, insertUser, makeInitials } from '../services/accounts.js';
import { flowsFor, passkeyOptional } from './auth.js';

const GONE = {
  error: 'invite_unavailable',
  message: 'This invite link has already been used, was cancelled, or has expired. Ask the household Owner for a new one.',
};

type InviteRow = typeof invites.$inferSelect;
const inviteStatus = (i: InviteRow, now: Date): 'pending' | 'accepted' | 'revoked' | 'expired' =>
  i.acceptedAt ? 'accepted' : i.revokedAt ? 'revoked' : new Date(i.expiresAt) <= now ? 'expired' : 'pending';

export function inviteRoutes(app: FastifyInstance, svc: AuthService): void {
  const { db, config } = svc;
  const auth = requireAuth(svc);
  const flowStore = flowsFor(svc);
  const forbidden = (reply: FastifyReply) =>
    reply.code(403).send({ error: 'forbidden', message: 'Only the Owner can invite people.' });

  app.post('/invites', { preHandler: auth }, async (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const b = z
      .object({
        name: z.string().trim().min(1).max(60),
        role: z.enum(ROLES).refine((r) => r !== 'owner', 'Invite as Adult, Member or Viewer; transfer ownership afterwards.'),
        startingVisibility: z.enum(['household', 'private']).default('household'),
      })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request', issues: b.error.issues });
    const now = svc.now();
    const token = randomToken(24);
    const row = db
      .insert(invites)
      .values({
        id: uuidv7(),
        householdId: req.auth!.user.householdId,
        name: b.data.name,
        role: b.data.role,
        startingVisibility: b.data.startingVisibility,
        tokenHash: sha256(token),
        expiresAt: new Date(now.getTime() + INVITE_TOKEN_MS).toISOString(),
        createdBy: req.auth!.user.id,
        createdAt: now.toISOString(),
      })
      .returning()
      .get();
    const url = `${baseUrl(config)}/join/${token}`;
    audit(db, now.toISOString(), req.auth!.user.id, 'invite.create', 'invite', row.id, { role: row.role });
    return reply.code(201).send({
      id: row.id,
      name: row.name,
      role: row.role,
      expiresAt: row.expiresAt,
      url,
      qrSvg: await QRCode.toString(url, { type: 'svg', margin: 1 }),
      status: 'pending',
    });
  });

  app.get('/invites', { preHandler: auth }, (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const now = svc.now();
    return db
      .select()
      .from(invites)
      .where(eq(invites.householdId, req.auth!.user.householdId))
      .orderBy(desc(invites.createdAt))
      .all()
      .map((i) => ({
        id: i.id,
        name: i.name,
        role: i.role,
        expiresAt: i.expiresAt,
        status: inviteStatus(i, now),
      }));
  });

  app.delete('/invites/:id', { preHandler: auth }, (req, reply) => {
    if (!authorize(req.auth!.actor, 'user:manage')) return forbidden(reply);
    const { id } = req.params as { id: string };
    const row = db.select().from(invites).where(and(eq(invites.id, id), eq(invites.householdId, req.auth!.user.householdId))).get();
    if (!row) return reply.code(404).send({ error: 'Not Found' });
    if (!row.acceptedAt && !row.revokedAt) {
      db.update(invites).set({ revokedAt: svc.now().toISOString() }).where(eq(invites.id, id)).run();
      audit(db, svc.now().toISOString(), req.auth!.user.id, 'invite.revoke', 'invite', id);
    }
    return reply.code(204).send();
  });

  const usable = (token: string) => {
    const row = db.select().from(invites).where(eq(invites.tokenHash, sha256(token))).get();
    return row && inviteStatus(row, svc.now()) === 'pending' ? row : null;
  };

  // Public: the invite page shows who invited you and the Tailscale steps.
  app.get('/invites/:token', (req, reply) => {
    const row = usable((req.params as { token: string }).token);
    if (!row) return reply.code(410).send(GONE);
    const hh = db.select().from(households).where(eq(households.id, row.householdId)).get()!;
    return { name: row.name, role: row.role, householdName: hh.name, expiresAt: row.expiresAt, passkeyOptional: passkeyOptional(svc) };
  });

  const Profile = z.object({
    name: z.string().trim().min(1).max(60).optional(),
    initials: z.string().trim().max(3).default(''),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  });

  app.post('/invites/:token/start', async (req, reply) => {
    const row = usable((req.params as { token: string }).token);
    if (!row) return reply.code(410).send(GONE);
    const b = z.object({ profile: Profile }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request', issues: b.error.issues });
    const profile = { ...b.data.profile, name: b.data.profile.name ?? row.name };
    const options = await registrationOptions(config, req, { id: row.id, name: profile.name }, []);
    const flowId = flowStore.create(options.challenge, { kind: 'invite', inviteId: row.id, profile });
    return { flowId, options };
  });

  app.post('/invites/:token/accept', async (req, reply) => {
    const row = usable((req.params as { token: string }).token);
    if (!row) return reply.code(410).send(GONE);
    const b = z
      .object({
        flowId: z.string(),
        response: z.unknown().optional(),
        pin: z.string().regex(PIN_PATTERN).optional(),
        skipPasskey: z.boolean().optional(),
        deviceLabel: z.string().max(60).optional(),
      })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request', issues: b.error.issues });
    const flow = flowStore.take(b.data.flowId);
    if (!flow || flow.data.kind !== 'invite' || flow.data.inviteId !== row.id) {
      return reply.code(410).send({ error: 'flow_expired', message: 'That took too long. Please start again.' });
    }
    let cred: Awaited<ReturnType<typeof verifyRegistration>> = null;
    if (b.data.skipPasskey && passkeyOptional(svc)) {
      if (!b.data.pin) return reply.code(400).send({ error: 'pin_required', message: 'Set a PIN when skipping the passkey.' });
    } else {
      cred = await verifyRegistration(config, req, b.data.response as RegistrationResponseJSON, flow.challenge).catch(() => null);
      if (!cred) return reply.code(400).send({ error: 'passkey_failed', message: 'The passkey could not be verified.' });
    }
    // Single use: claim the invite atomically before creating anything.
    const nowIso = svc.now().toISOString();
    const claimed = db
      .update(invites)
      .set({ acceptedAt: nowIso })
      .where(and(eq(invites.id, row.id), isNull(invites.acceptedAt)))
      .run();
    if (claimed.changes !== 1) return reply.code(410).send(GONE);
    const recoveryCode = generateRecoveryCode();
    const profile = flow.data.profile;
    const userId = insertUser(db, nowIso, {
      householdId: row.householdId,
      profile: { name: profile.name ?? row.name, initials: profile.initials || makeInitials(profile.name ?? row.name), color: profile.color },
      role: row.role as 'adult' | 'member' | 'viewer',
      pinHash: b.data.pin ? await hashSecret(b.data.pin) : null,
      recoveryHash: await hashSecret(normalizeRecoveryCode(recoveryCode)),
    });
    if (cred) storePasskey(db, userId, cred, b.data.deviceLabel ?? 'First device', nowIso);
    audit(db, nowIso, userId, 'invite.accept', 'invite', row.id);
    const user = db.select().from(users).where(eq(users.id, userId)).get()!;
    await svc.startSession(req, reply, user, { deviceLabel: b.data.deviceLabel });
    return reply.code(201).send({ userId, recoveryCode });
  });
}

