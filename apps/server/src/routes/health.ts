import type { FastifyInstance } from 'fastify';
import type { Database } from 'better-sqlite3';
import type { SchedulerState } from '../scheduler.js';

export interface HealthDeps {
  sqlite: Database;
  version: string;
  appEnv: string;
  /** Filled in by the backup scheduler (later in doc 03). */
  state: SchedulerState;
}

/** Public to the tailnet: no paths, secrets or personal data. */
export function healthRoutes(app: FastifyInstance, deps: HealthDeps): void {
  const handler = () => {
    let dbOk: boolean;
    let migrations = 0;
    try {
      dbOk = deps.sqlite.prepare('select 1 as ok').get() !== undefined;
      const row = deps.sqlite.prepare('select count(*) as n from __drizzle_migrations').get() as
        { n: number } | undefined;
      migrations = row?.n ?? 0;
    } catch {
      dbOk = false;
    }
    const warnings: string[] = [];
    if (deps.state.lastBackupAt) {
      const hours = (Date.now() - Date.parse(deps.state.lastBackupAt)) / 3_600_000;
      if (hours > 36) warnings.push(`Last backup is ${Math.round(hours)} hours old`);
    }
    if (deps.state.lastBackupError) warnings.push('Last backup attempt failed');
    return {
      status: dbOk ? 'ok' : 'degraded',
      version: deps.version,
      env: deps.appEnv,
      uptimeSeconds: Math.round(process.uptime()),
      db: { ok: dbOk, migrations },
      lastBackupAt: deps.state.lastBackupAt,
      lastBackupBytes: deps.state.lastBackupBytes,
      warnings,
      schedulerLastTick: deps.state.schedulerLastTick,
      queueDepth: deps.state.queueDepth,
    };
  };
  app.get('/health', handler);
}
