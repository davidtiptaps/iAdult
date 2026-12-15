import fs from 'node:fs';
import type { Writable } from 'node:stream';
import { systemClock, type Clock } from '@iadult/shared';
import fastifyHelmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { loadConfig, type Config } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { AuthService } from './auth/service.js';
import { authRoutes } from './routes/auth.js';
import { deviceRoutes } from './routes/devices.js';
import { healthRoutes } from './routes/health.js';
import { inviteRoutes } from './routes/invites.js';
import { peopleRoutes } from './routes/people.js';
import { runHousekeeping } from './services/housekeeping.js';
import type { PushSender } from './services/notifications.js';
import { createWebPushSender } from './services/webpush.js';
import { itemRoutes } from './routes/items.js';
import { syncRoutes } from './routes/sync.js';
import { fileRoutes } from './routes/files.js';
import { reminderActionRoutes } from './routes/reminder-actions.js';
import { sendDigests } from './services/digest.js';
import { evaluateRules } from './services/reminders.js';
import { startScheduler, type SchedulerState } from './scheduler.js';
import { API_VERSION, readVersion } from './version.js';

export interface BuildAppOptions {
  dbPath: string;
  config?: Partial<Config>;
  /** Source of timestamps. Defaults to the system clock; tests inject a fixed one. */
  clock?: Clock;
  /** Where structured logs go (file + console). Without it Fastify's default console logger is used. */
  logStream?: Writable;
  /** Start the nightly backup timer (the real server does; tests do not). */
  scheduler?: boolean;
  /** Delivers push messages. Defaults to real Web Push when VAPID keys exist; tests pass a fake. */
  push?: PushSender;
  /** Receives the AuthService so tests and the CLI can reach the same instance. */
  onReady?: (svc: AuthService) => void;
}

const NO_CACHE = new Set(['index.html', 'sw.js', 'registerSW.js', 'manifest.webmanifest']);

export function buildApp({
  dbPath,
  config: overrides,
  clock = systemClock,
  logStream,
  scheduler = false,
  push,
  onReady,
}: BuildAppOptions): FastifyInstance {
  const config: Config = { ...loadConfig(), ...overrides, dbPath };
  const { db, sqlite } = createDb(dbPath, config.appEnv);
  runMigrations(db);

  // Never log request bodies: the default serializers only log method, url and host.
  const app = Fastify({
    logger:
      process.env.NODE_ENV === 'test'
        ? false
        : logStream
          ? { level: config.logLevel, stream: logStream }
          : { level: config.logLevel },
  });
  app.addHook('onClose', () => {
    sqlite.close();
  });

  // Security headers. HSTS and upgrade-insecure-requests stay off: localhost is plain http,
  // and Tailscale Serve already provides https on the tailnet name.
  void app.register(fastifyHelmet, {
    strictTransportSecurity: false,
    referrerPolicy: { policy: 'no-referrer' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
  });

  // Warn (once per host) when requests arrive under a name other than PUBLIC_URL.
  if (config.publicUrl) {
    const expected = new URL(config.publicUrl).host.toLowerCase();
    const warned = new Set<string>();
    app.addHook('onRequest', (req, _reply, done) => {
      const host = (req.headers.host ?? '').toLowerCase();
      const local = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host);
      if (host && host !== expected && !local && !warned.has(host)) {
        warned.add(host);
        req.log.warn({ host, expected }, 'Request Host does not match PUBLIC_URL');
      }
      done();
    });
  }

  // Reject clients built for another API version, with a message the app can show.
  app.addHook('onRequest', (req, reply, done) => {
    const sent = req.headers['x-api-version'];
    if (req.url.startsWith('/api/') && sent !== undefined && String(sent) !== String(API_VERSION)) {
      void reply.code(426).send({
        error: 'client_too_old',
        message: 'This app is out of date. Close it and reopen it to update.',
        serverApiVersion: API_VERSION,
      });
      return;
    }
    done();
  });

  const state: SchedulerState = {
    lastBackupAt: null,
    lastBackupBytes: null,
    lastBackupError: null,
    schedulerLastTick: null,
    queueDepth: 0,
  };
  if (scheduler) {
    const job = startScheduler(sqlite, config, state, app.log);
    app.addHook('onClose', () => {
      job.stop();
    });
  }
  const svc = new AuthService(db, config, clock, push ?? (config.vapid ? createWebPushSender(config.vapid) : undefined));
  app.decorateRequest('auth', null);
  if (scheduler) {
    const ruleTimer = setInterval(() => {
      void evaluateRules(svc, clock.now()).catch((err: unknown) => app.log.error({ err }, 'Reminder check failed'));
      void sendDigests(svc, clock.now()).catch((err: unknown) => app.log.error({ err }, 'Digest failed'));
    }, 60_000);
    ruleTimer.unref();
    app.addHook('onClose', () => {
      clearInterval(ruleTimer);
    });
    const timer = setInterval(() => {
      void runHousekeeping(svc).catch((err: unknown) => app.log.error({ err }, 'Housekeeping failed'));
    }, 10 * 60_000);
    timer.unref();
    app.addHook('onClose', () => {
      clearInterval(timer);
    });
  }
  onReady?.(svc);
  const health = { sqlite, version: readVersion(), appEnv: config.appEnv, state };
  healthRoutes(app, health);
  void app.register(
    (api, _opts, done) => {
      healthRoutes(api, health);
      authRoutes(api, svc);
      peopleRoutes(api, svc);
      inviteRoutes(api, svc);
      deviceRoutes(api, svc);
      itemRoutes(api, svc, config, clock);
      syncRoutes(api, svc, clock);
      fileRoutes(api, svc, config, clock);
      reminderActionRoutes(api, svc, clock);
      done();
    },
    { prefix: '/api' },
  );
  app.get('/api/version', () => ({ server: health.version, api: API_VERSION }));

  // The same process serves the built PWA.
  if (fs.existsSync(config.webDir)) {
    void app.register(fastifyStatic, {
      root: config.webDir,
      setHeaders(res, filePath) {
        const parts = filePath.split(/[\\/]/);
        const base = parts.pop() ?? '';
        const hashed = parts.includes('assets') || base.startsWith('workbox-');
        res.header(
          'Cache-Control',
          hashed && !NO_CACHE.has(base) ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
      },
    });
    app.setNotFoundHandler((req, reply) => {
      const wantsHtml = (req.headers.accept ?? '').includes('text/html');
      if (req.method === 'GET' && wantsHtml && !req.url.startsWith('/api/')) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'Not found' });
    });
  } else {
    app.log.warn(`Web app folder not found (${config.webDir}); run "pnpm build" to serve the PWA.`);
  }
  return app;
}
