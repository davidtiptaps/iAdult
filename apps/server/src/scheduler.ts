import { Cron } from 'croner';
import type { FastifyBaseLogger } from 'fastify';
import { createBackup, dayName, latestBackup } from './backup.js';
import { dataPaths, type Config } from './config.js';
import type { Database } from 'better-sqlite3';

export interface SchedulerState {
  lastBackupAt: string | null;
  lastBackupBytes: number | null;
  lastBackupError: string | null;
  schedulerLastTick: string | null;
  queueDepth: number;
}

export const BACKUP_HOUR = 3;

/**
 * One in-process timer that wakes once a minute (idle CPU stays near zero). It runs the nightly
 * backup after 03:00 local time if today has none yet, which also catches up after sleep or a reboot.
 */
export function startScheduler(
  sqlite: Database,
  config: Config,
  state: SchedulerState,
  log: FastifyBaseLogger,
  now: () => Date = () => new Date(),
): { stop: () => void; tick: () => Promise<void> } {
  const dirs = dataPaths(config.dataDir);
  const last = latestBackup(dirs.backups);
  if (last) {
    state.lastBackupAt = last.createdAt;
    state.lastBackupBytes = last.bytes;
  }
  let running = false;
  const tick = async (): Promise<void> => {
    const t = now();
    state.schedulerLastTick = t.toISOString();
    if (running || t.getHours() < BACKUP_HOUR) return;
    const today = dayName(t);
    if (state.lastBackupAt && dayName(new Date(state.lastBackupAt)) === today) return;
    running = true;
    try {
      const r = await createBackup(sqlite, config, t);
      state.lastBackupAt = r.createdAt;
      state.lastBackupBytes = r.bytes;
      state.lastBackupError = null;
      log.info({ backup: r.name, bytes: r.bytes, mirrored: r.mirrored }, 'Nightly backup done');
    } catch (err) {
      state.lastBackupError = (err as Error).message;
      log.error({ err }, 'Nightly backup failed');
    } finally {
      running = false;
    }
  };
  const job = new Cron('* * * * *', { protect: true }, () => {
    void tick();
  });
  return { stop: () => job.stop(), tick };
}
