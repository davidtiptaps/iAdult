import { and, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { AuthService, requireAuth } from '../auth/service.js';
import {
  generateRecoveryCode,
  hashSecret,
  normalizeRecoveryCode,
  PIN_PATTERN,
  sha256,
  verifySecret,
} from '../auth/secrets.js';
import {
  authenticationOptions,
  FlowStore,
  registrationOptions,
  storePasskey,
  verifyLogin,
  verifyRegistration,
} from '../auth/webauthn.js';
import { passkeys, sessions, setupTokens, users } from '../db/schema.js';
import { audit } from '../services/audit.js';
import {
  createHouseholdWithOwner,
  findSetupToken,
  hasUsers,
  makeInitials,
  removeSetupLinkFile,
} from '../services/accounts.js';
import { UNLOCK_WINDOW_MS } from '../auth/service.js';

const Profile = z.object({
  name: z.string().trim().min(1).max(60),
  initials: z.string().trim().max(3).default(''),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
const Pin = z.string().regex(PIN_PATTERN, 'PIN must be 6 to 8 digits');

export interface SetupFlow {
  kind: 'setup';
  token: string;
  householdName: string;
  profile: z.infer<typeof Profile>;
}
export interface LoginFlow {
  kind: 'login';
}
export interface AddPasskeyFlow {
  kind: 'add';
  userId: string;
}
export type Flow = { kind: 'reset'; token: string; userId: string } | SetupFlow | LoginFlow | AddPasskeyFlow | { kind: 'invite'; inviteId: string; profile: z.infer<typeof Profile> };

export const flows = new WeakMap<AuthService, FlowStore<Flow>>();
export function flowsFor(svc: AuthService): FlowStore<Flow> {
  let f = flows.get(svc);
  if (!f) flows.set(svc, (f = new FlowStore<Flow>()));
  return f;
}

/** Passkey-less setup is for development and tests only: real households must use a passkey. */
export const passkeyOptional = (svc: AuthService): boolean =>
  svc.config.appEnv === 'dev' || svc.config.appEnv === 'test';

function tooMany(reply: FastifyReply, ms: number) {
  return reply
    .code(429)
    .send({ error: 'locked', message: `Too many tries. Wait ${Math.ceil(ms / 60000)} minutes.`, retryAfterMs: ms });
}

export function authRoutes(app: FastifyInstance, svc: AuthService): void {
  const { db, config } = svc;
  const flowStore = flowsFor(svc);
  const auth = requireAuth(svc);

  // ----- first-run setup -----
  app.get('/setup/status', (req) => {
    const token = String((req.query as { token?: string }).token ?? '');
    return {
      needsSetup: !hasUsers(db),
      tokenValid: !hasUsers(db) && !!token && !!findSetupToken(db, svc.clock, token),
      passkeyOptional: passkeyOptional(svc),
    };
  });

  app.post('/setup/start', async (req, reply) => {
    const b = z
      .object({ token: z.string().min(10), householdName: z.string().trim().min(1).max(80), profile: Profile })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request', issues: b.error.issues });
    if (hasUsers(db) || !findSetupToken(db, svc.clock, b.data.token)) {
      return reply.code(410).send({ error: 'setup_closed', message: 'This setup link has already been used or has expired.' });
    }
    const userId = 'pending-setup';
    const options = await registrationOptions(config, req, { id: userId, name: b.data.profile.name }, []);
    const flowId = flowStore.create(options.challenge, {
      kind: 'setup',
      token: b.data.token,
      householdName: b.data.householdName,
      profile: b.data.profile,
    });
    return { flowId, options };
  });

  app.post('/setup/complete', async (req, reply) => {
    const b = z
      .object({
        flowId: z.string(),
        response: z.unknown().optional(),
        pin: Pin.optional(),
        skipPasskey: z.boolean().optional(),
        deviceLabel: z.string().max(60).optional(),
        timezone: z.string().max(60).optional(),
      })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request', issues: b.error.issues });
    const flow = flowStore.take(b.data.flowId);
    if (!flow || flow.data.kind !== 'setup') {
      return reply.code(410).send({ error: 'flow_expired', message: 'That took too long. Please start again.' });
    }
    const setup = flow.data;
    if (hasUsers(db) || !findSetupToken(db, svc.clock, setup.token)) {
      return reply.code(410).send({ error: 'setup_closed', message: 'This setup link has already been used or has expired.' });
    }
    let cred: Awaited<ReturnType<typeof verifyRegistration>> = null;
    if (b.data.skipPasskey && passkeyOptional(svc)) {
      if (!b.data.pin) return reply.code(400).send({ error: 'pin_required', message: 'Set a PIN when skipping the passkey.' });
    } else {
      try {
        cred = await verifyRegistration(config, req, b.data.response as RegistrationResponseJSON, flow.challenge);
      } catch {
        cred = null;
      }
      if (!cred) return reply.code(400).send({ error: 'passkey_failed', message: 'The passkey could not be verified.' });
    }
    const now = svc.now().toISOString();
    const recoveryCode = generateRecoveryCode();
    const { userId, householdId } = createHouseholdWithOwner(db, now, {
      householdName: setup.householdName,
      profile: { ...setup.profile, initials: setup.profile.initials || makeInitials(setup.profile.name) },
      pinHash: b.data.pin ? await hashSecret(b.data.pin) : null,
      recoveryHash: await hashSecret(normalizeRecoveryCode(recoveryCode)),
      timezone: b.data.timezone ?? config.timezone,
    });
    if (cred) storePasskey(db, userId, cred, b.data.deviceLabel ?? 'First device', now);
    db.update(setupTokens).set({ usedAt: now }).where(eq(setupTokens.tokenHash, sha256(setup.token))).run();
    audit(db, now, userId, 'household.create', 'household', householdId);
    removeSetupLinkFile(config);
    const user = db.select().from(users).where(eq(users.id, userId)).get()!;
    await svc.startSession(req, reply, user, { deviceLabel: b.data.deviceLabel });
    return reply.code(201).send({ userId, householdId, recoveryCode });
  });

  // ----- Owner reset (iadult reset-owner on the server machine issues the link) -----
  const resetToken = (token: string) => {
    const row = findSetupToken(db, svc.clock, token);
    return row && row.kind === 'owner-reset' ? row : null;
  };
  app.get('/setup/reset/status', (req) => {
    const token = String((req.query as { token?: string }).token ?? '');
    const ok = !!token && !!resetToken(token);
    return {
      tokenValid: ok,
      passkeyOptional: passkeyOptional(svc),
      owners: ok
        ? db
            .select({ id: users.id, name: users.name })
            .from(users)
            .where(and(eq(users.role, 'owner'), eq(users.status, 'active')))
            .all()
        : [],
    };
  });
  app.post('/setup/reset/start', async (req, reply) => {
    const b = z.object({ token: z.string().min(10), userId: z.string() }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request' });
    const owner = db.select().from(users).where(and(eq(users.id, b.data.userId), eq(users.role, 'owner'), eq(users.status, 'active'))).get();
    if (!resetToken(b.data.token) || !owner) {
      return reply.code(410).send({ error: 'reset_closed', message: 'This reset link has already been used or has expired.' });
    }
    const options = await registrationOptions(config, req, { id: owner.id, name: owner.name }, []);
    return { flowId: flowStore.create(options.challenge, { kind: 'reset', token: b.data.token, userId: owner.id }), options };
  });
  app.post('/setup/reset/complete', async (req, reply) => {
    const b = z
      .object({ flowId: z.string(), response: z.unknown().optional(), pin: Pin.optional(), skipPasskey: z.boolean().optional(), deviceLabel: z.string().max(60).optional() })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request', issues: b.error.issues });
    const flow = flowStore.take(b.data.flowId);
    if (!flow || flow.data.kind !== 'reset' || !resetToken(flow.data.token)) {
      return reply.code(410).send({ error: 'reset_closed', message: 'This reset link has already been used or has expired.' });
    }
    let cred: Awaited<ReturnType<typeof verifyRegistration>> = null;
    if (b.data.skipPasskey && passkeyOptional(svc)) {
      if (!b.data.pin) return reply.code(400).send({ error: 'pin_required', message: 'Set a PIN when skipping the passkey.' });
    } else {
      cred = await verifyRegistration(config, req, b.data.response as RegistrationResponseJSON, flow.challenge).catch(() => null);
      if (!cred) return reply.code(400).send({ error: 'passkey_failed', message: 'The passkey could not be verified.' });
    }
    const now = svc.now().toISOString();
    const userId = flow.data.userId;
    const recoveryCode = generateRecoveryCode();
    // Everything the old devices could do ends: the person lost them.
    svc.endAllSessions(userId);
    db.delete(passkeys).where(eq(passkeys.userId, userId)).run();
    db.update(users)
      .set({
        recoveryHash: await hashSecret(normalizeRecoveryCode(recoveryCode)),
        pinHash: b.data.pin ? await hashSecret(b.data.pin) : null,
      })
      .where(eq(users.id, userId))
      .run();
    if (cred) storePasskey(db, userId, cred, b.data.deviceLabel ?? 'New device', now);
    db.update(setupTokens).set({ usedAt: now }).where(eq(setupTokens.tokenHash, sha256(flow.data.token))).run();
    audit(db, now, userId, 'owner.reset', 'user', userId);
    const user = db.select().from(users).where(eq(users.id, userId)).get()!;
    await svc.startSession(req, reply, user, { deviceLabel: b.data.deviceLabel });
    return { userId, recoveryCode };
  });

  // ----- people list for the sign-in screen (names only) -----
  app.get('/auth/people', () =>
    db
      .select({ id: users.id, name: users.name, initials: users.initials, color: users.color, hasPin: users.pinHash })
      .from(users)
      .where(eq(users.status, 'active'))
      .all()
      .map((u) => ({ ...u, hasPin: !!u.hasPin })),
  );

  // ----- passkey sign-in -----
  app.post('/auth/passkey/login/options', async (req) => {
    const options = await authenticationOptions(config, req);
    return { flowId: flowStore.create(options.challenge, { kind: 'login' }), options };
  });

  app.post('/auth/passkey/login/verify', async (req, reply) => {
    const b = z
      .object({ flowId: z.string(), response: z.unknown(), deviceLabel: z.string().max(60).optional(), trust: z.boolean().optional() })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request' });
    const flow = flowStore.take(b.data.flowId);
    if (!flow || flow.data.kind !== 'login') return reply.code(410).send({ error: 'flow_expired', message: 'Please try again.' });
    const lock = svc.limiter.lockedFor(`ip:${req.ip}`, Date.now());
    if (lock) return tooMany(reply, lock);
    const ok = await verifyLogin(db, config, req, b.data.response as AuthenticationResponseJSON, flow.challenge);
    const user = ok ? db.select().from(users).where(eq(users.id, ok.userId)).get() : undefined;
    if (!ok || !user || user.status !== 'active') {
      svc.limiter.fail(`ip:${req.ip}`, Date.now());
      return reply.code(401).send({ error: 'sign_in_failed', message: 'That passkey did not work.' });
    }
    // Already signed in as this person: this is an unlock (e.g. for a sensitive document).
    const current = svc.authenticate(req);
    if (current && current.user.id === user.id) {
      db.update(sessions)
        .set({ unlockedUntil: new Date(svc.now().getTime() + UNLOCK_WINDOW_MS).toISOString() })
        .where(eq(sessions.id, current.sessionId))
        .run();
      return { ok: true, unlocked: true };
    }
    await svc.startSession(req, reply, user, { trust: b.data.trust, deviceLabel: b.data.deviceLabel });
    return { ok: true, userId: user.id };
  });

  // ----- add another passkey (signed in) -----
  app.post('/auth/passkey/register/options', { preHandler: auth }, async (req) => {
    const u = req.auth!.user;
    const existing = db.select().from(passkeys).where(eq(passkeys.userId, u.id)).all();
    const options = await registrationOptions(config, req, { id: u.id, name: u.name }, existing.map((p) => p.credentialId));
    return { flowId: flowStore.create(options.challenge, { kind: 'add', userId: u.id }), options };
  });

  app.post('/auth/passkey/register/verify', { preHandler: auth }, async (req, reply) => {
    const b = z.object({ flowId: z.string(), response: z.unknown(), label: z.string().max(60).optional() }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request' });
    const flow = flowStore.take(b.data.flowId);
    if (!flow || flow.data.kind !== 'add' || flow.data.userId !== req.auth!.user.id) {
      return reply.code(410).send({ error: 'flow_expired', message: 'Please try again.' });
    }
    const cred = await verifyRegistration(config, req, b.data.response as RegistrationResponseJSON, flow.challenge).catch(() => null);
    if (!cred) return reply.code(400).send({ error: 'passkey_failed', message: 'The passkey could not be verified.' });
    storePasskey(db, req.auth!.user.id, cred, b.data.label ?? req.auth!.device.label, svc.now().toISOString());
    audit(db, svc.now().toISOString(), req.auth!.user.id, 'passkey.add', 'user', req.auth!.user.id);
    return reply.code(201).send({ ok: true });
  });

  // ----- PIN fallback -----
  app.post('/auth/pin', async (req, reply) => {
    const b = z
      .object({ userId: z.string(), pin: z.string().max(20), trust: z.boolean().optional(), deviceLabel: z.string().max(60).optional() })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request' });
    const key = `pin:${b.data.userId}`;
    const lock = svc.limiter.lockedFor(key, Date.now());
    if (lock) return tooMany(reply, lock);
    const user = db.select().from(users).where(eq(users.id, b.data.userId)).get();
    const ok = !!user && user.status === 'active' && !!user.pinHash && (await verifySecret(user.pinHash, b.data.pin));
    if (!ok || !user) {
      svc.limiter.fail(key, Date.now());
      return reply.code(401).send({ error: 'sign_in_failed', message: 'That PIN did not work.' });
    }
    svc.limiter.succeed(key);
    const current = svc.authenticate(req);
    if (current && current.user.id === user.id) {
      db.update(sessions)
        .set({ unlockedUntil: new Date(svc.now().getTime() + UNLOCK_WINDOW_MS).toISOString() })
        .where(eq(sessions.id, current.sessionId))
        .run();
      return { ok: true, unlocked: true };
    }
    await svc.startSession(req, reply, user, { trust: b.data.trust, deviceLabel: b.data.deviceLabel });
    return { ok: true, userId: user.id };
  });

  app.post('/auth/logout', { preHandler: auth }, (req, reply) => {
    svc.endSession(req.auth!.sessionId);
    svc.clearCookies(req, reply);
    return reply.code(204).send();
  });

  // ----- recovery code -----
  app.post('/auth/recover', async (req, reply) => {
    const b = z
      .object({ userId: z.string(), code: z.string().max(60), deviceLabel: z.string().max(60).optional() })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Bad Request' });
    const key = `recover:${b.data.userId}`;
    const lock = svc.limiter.lockedFor(key, Date.now());
    if (lock) return tooMany(reply, lock);
    const user = db.select().from(users).where(eq(users.id, b.data.userId)).get();
    const ok =
      !!user &&
      user.status === 'active' &&
      !!user.recoveryHash &&
      (await verifySecret(user.recoveryHash, normalizeRecoveryCode(b.data.code)));
    if (!ok || !user) {
      svc.limiter.fail(key, Date.now());
      return reply.code(401).send({ error: 'recovery_failed', message: 'That recovery code did not work.' });
    }
    svc.limiter.succeed(key);
    const next = generateRecoveryCode();
    db.update(users)
      .set({ recoveryHash: await hashSecret(normalizeRecoveryCode(next)) })
      .where(eq(users.id, user.id))
      .run();
    audit(db, svc.now().toISOString(), user.id, 'auth.recover', 'user', user.id);
    await svc.startSession(req, reply, user, { deviceLabel: b.data.deviceLabel });
    return { ok: true, userId: user.id, newRecoveryCode: next };
  });
}
