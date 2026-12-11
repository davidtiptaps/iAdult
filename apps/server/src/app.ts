import Fastify, { type FastifyInstance } from 'fastify';
import { loadConfig, type Config } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { ensureOwner } from './db/seed.js';
import { healthRoutes } from './routes/health.js';
import { itemRoutes } from './routes/items.js';

export interface BuildAppOptions {
  dbPath: string;
  config?: Partial<Config>;
}

export function buildApp({ dbPath, config: overrides }: BuildAppOptions): FastifyInstance {
  const config: Config = { ...loadConfig(), ...overrides, dbPath };
  const { db, sqlite } = createDb(dbPath);
  runMigrations(db);
  ensureOwner(db, config);

  // Never log request bodies: the default serializers only log method, url and host.
  const app = Fastify({ logger: process.env.NODE_ENV === 'test' ? false : true });
  app.addHook('onClose', () => {
    sqlite.close();
  });
  healthRoutes(app);
  itemRoutes(app, db, config);
  return app;
}
