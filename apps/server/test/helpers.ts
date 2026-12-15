import type { FastifyInstance } from 'fastify';
import type { Clock } from '@iadult/shared';
import { buildApp } from '../src/app.js';
import type { AuthService } from '../src/auth/service.js';
import { createSetupLink } from '../src/services/accounts.js';
import type { PushMessage, PushSender } from '../src/services/notifications.js';

export class TestClock implements Clock {
  constructor(public date = new Date('2026-12-14T12:00:00.000Z')) {}
  now(): Date {
    return new Date(this.date);
  }
  advance(ms: number): void {
    this.date = new Date(this.date.getTime() + ms);
  }
}

export class FakePush implements PushSender {
  sent: Array<{ subscription: Record<string, unknown>; message: PushMessage }> = [];
  gone = new Set<string>();
  send(subscription: Record<string, unknown>, message: PushMessage): Promise<'ok' | 'gone'> {
    if (this.gone.has(String(subscription.endpoint))) return Promise.resolve('gone');
    this.sent.push({ subscription, message });
    return Promise.resolve('ok');
  }
}

export interface Harness {
  app: FastifyInstance;
  svc: AuthService;
  clock: TestClock;
  push: FakePush;
}

export function harness(config: Record<string, unknown> = {}): Harness {
  const clock = new TestClock();
  const push = new FakePush();
  let svc!: AuthService;
  const app = buildApp({
    dbPath: ':memory:',
    clock,
    push,
    config: { appEnv: 'test', ...config },
    onReady: (s) => {
      svc = s;
    },
  });
  return { app, svc, clock, push };
}

/** A browser stand-in: keeps cookies between requests. */
export class Client {
  cookies = new Map<string, string>();
  constructor(
    readonly app: FastifyInstance,
    readonly userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
  ) {}

  async req(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: unknown, extraHeaders: Record<string, string> = {}) {
    const res = await this.app.inject({
      method,
      url: url.startsWith('/') ? url : `/${url}`,
      payload: payload as never,
      headers: {
        ...extraHeaders,
        'user-agent': this.userAgent,
        cookie: [...this.cookies].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; '),
      },
    });
    for (const c of ([] as string[]).concat((res.headers['set-cookie'] as string | string[] | undefined) ?? [])) {
      const [pair] = c.split(';');
      const i = pair!.indexOf('=');
      const name = pair!.slice(0, i);
      const value = decodeURIComponent(pair!.slice(i + 1));
      if (c.includes('Max-Age=0') || value === '') this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return res;
  }
  get = (url: string) => this.req('GET', url);
  post = (url: string, body?: unknown) => this.req('POST', `/api${url}`, body ?? {});
  patch = (url: string, body?: unknown) => this.req('PATCH', `/api${url}`, body ?? {});
  upload = (url: string, body: Buffer, mime: string) => this.req('POST', `/api${url}`, body, { 'content-type': mime });
  del = (url: string) => this.req('DELETE', `/api${url}`);
  api = (url: string) => this.req('GET', `/api${url}`);
}

export const PIN = '482916';

export function tokenFromUrl(url: string): string {
  return decodeURIComponent(new URL(url).searchParams.get('token') ?? url.split('/').pop()!);
}

/** First-run setup through the real endpoints (PIN only, which dev and test allow). */
export async function setupOwner(h: Harness, name = 'Olivia Owner'): Promise<Client> {
  const link = createSetupLink(h.svc.db, h.svc.config, h.clock)!;
  const c = new Client(h.app);
  const start = await c.post('/setup/start', {
    token: tokenFromUrl(link.url),
    householdName: 'The Smiths',
    profile: { name, initials: '', color: '#4f46e5' },
  });
  if (start.statusCode !== 200) throw new Error(`setup/start ${start.statusCode} ${start.body}`);
  const done = await c.post('/setup/complete', { flowId: start.json().flowId, skipPasskey: true, pin: PIN });
  if (done.statusCode !== 201) throw new Error(`setup/complete ${done.statusCode} ${done.body}`);
  (c as Client & { recoveryCode?: string }).recoveryCode = done.json().recoveryCode;
  return c;
}

/** Owner invites someone; they accept on their own device. Returns their client. */
export async function inviteAndJoin(
  h: Harness,
  owner: Client,
  name: string,
  role: 'adult' | 'member' | 'viewer',
  ua = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)',
): Promise<Client> {
  const inv = await owner.post('/invites', { name, role });
  if (inv.statusCode !== 201) throw new Error(`invite ${inv.statusCode} ${inv.body}`);
  const token = tokenFromUrl(inv.json().url);
  const c = new Client(h.app, ua);
  const start = await c.post(`/invites/${token}/start`, { profile: { color: '#0d9488' } });
  if (start.statusCode !== 200) throw new Error(`invite start ${start.statusCode} ${start.body}`);
  const acc = await c.post(`/invites/${token}/accept`, { flowId: start.json().flowId, skipPasskey: true, pin: PIN });
  if (acc.statusCode !== 201) throw new Error(`accept ${acc.statusCode} ${acc.body}`);
  return c;
}

export async function me(c: Client): Promise<{ id: string; name: string }> {
  return (await c.api('/me')).json().user;
}
