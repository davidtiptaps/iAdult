import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import path from 'node:path';
import { assertDataDirAllowed, loadConfig, type AppEnv } from '../config.js';
import * as schema from './schema.js';

export type Db = ReturnType<typeof createDb>['db'];

export function createDb(dbPath: string, appEnv: AppEnv = loadConfig().appEnv) {
  if (dbPath !== ':memory:') assertDataDirAllowed(path.dirname(dbPath), appEnv);
  const sqlite = new Database(dbPath);
  if (dbPath !== ':memory:') sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}
