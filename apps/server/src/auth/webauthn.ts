import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import type { Config } from '../config.js';
import type { Db } from '../db/client.js';
import { passkeys } from '../db/schema.js';
import { randomToken } from './secrets.js';

interface Flow<T> {
  challenge: string;
  expires: number;
  data: T;
}

/** Short-lived, in-memory challenge store. Single process, so no shared storage is needed. */
export class FlowStore<T = Record<string, unknown>> {
  private readonly flows = new Map<string, Flow<T>>();
  create(challenge: string, data: T, ttlMs = 5 * 60_000): string {
    const id = randomToken(18);
    this.flows.set(id, { challenge, data, expires: Date.now() + ttlMs });
    for (const [k, f] of this.flows) if (f.expires < Date.now()) this.flows.delete(k);
    return id;
  }
  /** Returns and removes the flow (a challenge is single use). */
  take(id: string): Flow<T> | undefined {
    const f = this.flows.get(id);
    this.flows.delete(id);
    return f && f.expires > Date.now() ? f : undefined;
  }
}

/** rpID and allowed origins for this request. Passkeys are bound to the Tailscale name. */
export function relyingParty(config: Config, req: FastifyRequest): { rpID: string; origins: string[] } {
  const origin = String(req.headers.origin ?? '');
  const local = /^http:\/\/localhost(:\d+)?$/.test(origin);
  if (local) return { rpID: 'localhost', origins: [origin] };
  if (config.publicUrl) {
    const u = new URL(config.publicUrl);
    return { rpID: u.hostname, origins: [u.origin] };
  }
  // No PUBLIC_URL: still accept the Tailscale name the browser is actually using, so a missing setting never breaks phone passkeys.
  const ts = /^https:\/\/([a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net)$/i.exec(origin);
  if (ts) return { rpID: ts[1]!.toLowerCase(), origins: [origin] };
  return { rpID: 'localhost', origins: [`http://localhost:${config.port}`, 'http://localhost:5173'] };
}

const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64url');
const fromB64 = (s: string): Uint8Array<ArrayBuffer> => new Uint8Array(Buffer.from(s, 'base64url'));

export async function registrationOptions(
  config: Config,
  req: FastifyRequest,
  user: { id: string; name: string },
  existingCredentialIds: string[],
) {
  const { rpID } = relyingParty(config, req);
  return generateRegistrationOptions({
    rpName: 'iAdult',
    rpID,
    userName: user.name,
    userID: new TextEncoder().encode(user.id),
    attestationType: 'none',
    excludeCredentials: existingCredentialIds.map((id) => ({ id })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  });
}

export async function verifyRegistration(
  config: Config,
  req: FastifyRequest,
  response: RegistrationResponseJSON,
  expectedChallenge: string,
) {
  const { rpID, origins } = relyingParty(config, req);
  const v = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origins,
    expectedRPID: rpID,
    requireUserVerification: false,
  });
  if (!v.verified) return null;
  const c = v.registrationInfo.credential;
  return {
    credentialId: c.id,
    publicKey: b64(c.publicKey),
    counter: c.counter,
    transports: (c.transports ?? []) as string[],
  };
}

export async function authenticationOptions(config: Config, req: FastifyRequest) {
  const { rpID } = relyingParty(config, req);
  return generateAuthenticationOptions({ rpID, userVerification: 'preferred' });
}

/** Verifies a login assertion against the stored passkey. Returns the passkey owner or null. */
export async function verifyLogin(
  db: Db,
  config: Config,
  req: FastifyRequest,
  response: AuthenticationResponseJSON,
  expectedChallenge: string,
): Promise<{ userId: string } | null> {
  const row = db.select().from(passkeys).where(eq(passkeys.credentialId, response.id)).get();
  if (!row) return null;
  const { rpID, origins } = relyingParty(config, req);
  try {
    const v = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origins,
      expectedRPID: rpID,
      requireUserVerification: false,
      credential: {
        id: row.credentialId,
        publicKey: fromB64(row.publicKey),
        counter: row.counter,
        transports: (row.transports ?? undefined) as never,
      },
    });
    if (!v.verified) return null;
    db.update(passkeys)
      .set({ counter: v.authenticationInfo.newCounter })
      .where(eq(passkeys.id, row.id))
      .run();
    return { userId: row.userId };
  } catch {
    return null;
  }
}

export function storePasskey(
  db: Db,
  userId: string,
  cred: { credentialId: string; publicKey: string; counter: number; transports: string[] },
  deviceLabel: string,
  nowIso: string,
): void {
  db.insert(passkeys)
    .values({
      id: uuidv7(),
      userId,
      credentialId: cred.credentialId,
      publicKey: cred.publicKey,
      counter: cred.counter,
      transports: cred.transports,
      deviceLabel,
      createdAt: nowIso,
    })
    .run();
}
