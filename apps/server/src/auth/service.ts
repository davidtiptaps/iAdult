import { and, eq, isNull, ne } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import type { Clock } from '@iadult/shared';
import type { Config } from '../config.js';
import type { Db } from '../db/client.js';
import { devices, sessions, users } from '../db/schema.js';
import { audit } from '../services/audit.js';
import { notify, type PushSender } from '../services/notifications.js';
import type { Actor, Role } from './permissions.js';
import { randomToken, sha256 } from './secrets.js';

export const SESSION_COOKIE = 'iadult_session';
export const DEVICE_COOKIE = 'iadult_device';
const DAY = 86_400_000;
export const TRUSTED_SESSION_MS = 30 * DAY;
export const UNTRUSTED_SESSION_MS = 12 * 3_600_000;
export const UNLOCK_WINDOW_MS = 60_000;

export type UserRow = typeof users.$inferSelect;
export type DeviceRow = typeof devices.$inferSelect;
export interface Auth {
  user: UserRow;
  actor: Actor;
  sessionId: string;
  device: DeviceRow;
  unlocked: boolean;
}
declare module 'fastify' {
  interface FastifyRequest {
    auth: Auth | null;
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function guessDeviceLabel(ua: string): string {
  if (/iPad/i.test(ua)) return 'iPad';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/Android/i.test(ua)) return 'Android phone';
  if (/Macintosh/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux computer';
  return 'Unknown device';
}

export function toActor(u: UserRow): Actor {
  return {
    id: u.id,
    role: u.role as Role,
    status: u.status as Actor['status'],
    canSeeSensitive: u.canSeeSensitive,
  };
}

/** Failed-attempt counter with lockout. In memory: a restart clears it, which only helps the owner. */
export class AttemptLimiter {
  private readonly state = new Map<string, { fails: number; lockedUntil: number }>();
  constructor(
    private readonly maxFails = 5,
    private readonly lockMs = 15 * 60_000,
  ) {}
  lockedFor(key: string, now: number): number {
    const s = this.state.get(key);
    return s && s.lockedUntil > now ? s.lockedUntil - now : 0;
  }
  fail(key: string, now: number): void {
    const s = this.state.get(key) ?? { fails: 0, lockedUntil: 0 };
    s.fails += 1;
    if (s.fails >= this.maxFails) {
      s.fails = 0;
      s.lockedUntil = now + this.lockMs;
    }
    this.state.set(key, s);
  }
  succeed(key: string): void {
    this.state.delete(key);
  }
}

export class AuthService {
  readonly limiter = new AttemptLimiter();
  constructor(
    readonly db: Db,
    readonly config: Config,
    readonly clock: Clock,
    readonly push?: PushSender,
  ) {}

  now(): Date {
    return this.clock.now();
  }

  private secureCookie(req: FastifyRequest): boolean {
    return (
      this.config.publicUrl?.startsWith('https://') === true ||
      req.headers['x-forwarded-proto'] === 'https' ||
      req.protocol === 'https'
    );
  }

  private cookie(req: FastifyRequest, name: string, value: string, maxAgeSec: number | null): string {
    const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Strict'];
    if (maxAgeSec !== null) parts.push(`Max-Age=${maxAgeSec}`);
    if (this.secureCookie(req)) parts.push('Secure');
    return parts.join('; ');
  }

  clearCookies(req: FastifyRequest, reply: FastifyReply): void {
    reply.header('set-cookie', [
      this.cookie(req, SESSION_COOKIE, '', 0),
    ]);
  }

  /** Looks up the signed-in user for a request, applying sliding expiry. Null when not signed in. */
  authenticate(req: FastifyRequest): Auth | null {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (!token) return null;
    const now = this.now();
    const sid = sha256(token);
    const s = this.db.select().from(sessions).where(eq(sessions.id, sid)).get();
    if (!s || new Date(s.expiresAt) <= now) return null;
    const user = this.db.select().from(users).where(eq(users.id, s.userId)).get();
    const device = this.db.select().from(devices).where(eq(devices.id, s.deviceId)).get();
    if (!user || user.status !== 'active' || !device || device.revokedAt) return null;
    // Sliding expiry for trusted devices; untrusted sessions keep their fixed 12 hours.
    if (device.trusted) {
      const newExpiry = new Date(now.getTime() + TRUSTED_SESSION_MS);
      if (newExpiry.getTime() - new Date(s.expiresAt).getTime() > 3_600_000) {
        this.db.update(sessions).set({ expiresAt: newExpiry.toISOString() }).where(eq(sessions.id, sid)).run();
      }
    }
    const nowIso = now.toISOString();
    if (!device.lastSeenAt || now.getTime() - new Date(device.lastSeenAt).getTime() > 60_000) {
      this.db.update(devices).set({ lastSeenAt: nowIso }).where(eq(devices.id, device.id)).run();
      this.db.update(users).set({ lastSeenAt: nowIso }).where(eq(users.id, user.id)).run();
    }
    return {
      user,
      actor: toActor(user),
      sessionId: sid,
      device,
      unlocked: !!s.unlockedUntil && new Date(s.unlockedUntil) > now,
    };
  }

  /** Signs a user in on this device (creating the device record the first time) and sets cookies. */
  async startSession(
    req: FastifyRequest,
    reply: FastifyReply,
    user: UserRow,
    opts: { trust?: boolean; deviceLabel?: string } = {},
  ): Promise<{ deviceId: string; newDevice: boolean }> {
    const now = this.now();
    const nowIso = now.toISOString();
    const ua = String(req.headers['user-agent'] ?? '');
    const existingId = parseCookies(req.headers.cookie)[DEVICE_COOKIE];
    let device = existingId
      ? this.db
          .select()
          .from(devices)
          .where(and(eq(devices.id, existingId), eq(devices.userId, user.id), isNull(devices.revokedAt)))
          .get()
      : undefined;
    let newDevice = false;
    const trusted = opts.trust ?? true;
    if (!device) {
      newDevice = true;
      device = this.db
        .insert(devices)
        .values({
          id: uuidv7(),
          userId: user.id,
          label: (opts.deviceLabel?.trim() || guessDeviceLabel(ua)).slice(0, 60),
          userAgent: ua.slice(0, 300),
          trusted,
          lastSeenAt: nowIso,
        })
        .returning()
        .get();
    } else {
      this.db
        .update(devices)
        .set({ lastSeenAt: nowIso, trusted })
        .where(eq(devices.id, device.id))
        .run();
    }
    const token = randomToken(32);
    const ttl = trusted ? TRUSTED_SESSION_MS : UNTRUSTED_SESSION_MS;
    this.db
      .insert(sessions)
      .values({
        id: sha256(token),
        userId: user.id,
        deviceId: device.id,
        createdAt: nowIso,
        expiresAt: new Date(now.getTime() + ttl).toISOString(),
        unlockedUntil: new Date(now.getTime() + UNLOCK_WINDOW_MS).toISOString(),
      })
      .run();
    this.db.update(users).set({ lastSeenAt: nowIso }).where(eq(users.id, user.id)).run();
    reply.header('set-cookie', [
      this.cookie(req, SESSION_COOKIE, token, Math.floor(ttl / 1000)),
      this.cookie(req, DEVICE_COOKIE, device.id, 400 * 86400),
    ]);
    audit(this.db, nowIso, user.id, 'auth.sign_in', 'device', device.id, { newDevice });
    if (newDevice) {
      const others = this.db
        .select()
        .from(devices)
        .where(and(eq(devices.userId, user.id), isNull(devices.revokedAt), ne(devices.id, device.id)))
        .all();
      if (others.length > 0) {
        await notify(this.db, this.push, now, this.config.timezone, {
          userId: user.id,
          kind: 'new_sign_in',
          category: 'security',
          title: `New sign-in on ${device.label}. Not you?`,
          body: 'Tap to review your devices and sign it out.',
          data: { deviceId: device.id },
          ignoreQuietHours: true,
        });
      }
    }
    return { deviceId: device.id, newDevice };
  }

  endSession(sessionId: string): void {
    this.db.delete(sessions).where(eq(sessions.id, sessionId)).run();
  }

  /** Ends every session of a device and drops its push subscription. */
  revokeDevice(deviceId: string, actorId: string): void {
    const nowIso = this.now().toISOString();
    this.db.delete(sessions).where(eq(sessions.deviceId, deviceId)).run();
    this.db
      .update(devices)
      .set({ revokedAt: nowIso, pushSubscription: null })
      .where(eq(devices.id, deviceId))
      .run();
    audit(this.db, nowIso, actorId, 'device.revoke', 'device', deviceId);
  }

  endAllSessions(userId: string): void {
    const nowIso = this.now().toISOString();
    this.db.delete(sessions).where(eq(sessions.userId, userId)).run();
    this.db
      .update(devices)
      .set({ revokedAt: nowIso, pushSubscription: null })
      .where(and(eq(devices.userId, userId), isNull(devices.revokedAt)))
      .run();
  }
}

export function requireAuth(svc: AuthService) {
  return (req: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void): void => {
    req.auth = svc.authenticate(req);
    if (!req.auth) {
      void reply.code(401).send({ error: 'unauthorized', message: 'Please sign in.' });
      return;
    }
    done();
  };
}
