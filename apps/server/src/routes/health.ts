import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';

export interface HealthDeps {
  sqlite: Database;
  version: string;
  appEnv: string;
  /** Filled in by the backup scheduler (later in doc 03). */
  state: { lastBackupAt: string | null; schedulerLastTick: string | null; queueDepth: number };
}

/** Public to the tailnet: no paths, secrets or personal data. */
export function healthRoutes(app: FastifyInstance, deps: HealthDeps): void {
  const handler = () => {
    let dbOk: boolean;
    let migrations = 0;
    try {
      dbOk = deps.sqlite.prepare('select 1 as ok').get() !== undefined;
      const row = deps.sqlite.prepare('select count(*) as n from __drizzle_migrations').get() as
        | { n: number }
        | undefined;
      migrations = row?.n ?? 0;
    } catch {
      dbOk = false;
    }
    return {
      status: dbOk ? 'ok' : 'degraded',
      version: deps.version,
      env: deps.appEnv,
      uptimeSeconds: Math.round(process.uptime()),
      db: { ok: dbOk, migrations },
      lastBackupAt: deps.state.lastBackupAt,
      schedulerLastTick: deps.state.schedulerLastTick,
      queueDepth: deps.state.queueDepth,
    };
  };
  app.get('/health', handler);
}
