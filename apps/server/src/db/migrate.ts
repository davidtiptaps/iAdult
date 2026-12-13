import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { bootstrapDataDir } from '../bootstrap.js';
import { loadConfig } from '../config.js';
import { createDb, type Db } from './client.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const migrationsFolder = path.resolve(here, '..', '..', 'drizzle');

export function runMigrations(db: Db): void {
  migrate(db, { migrationsFolder });
}

function isMain(): boolean {
  return (
    process.argv[1] !== undefined &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  );
}

if (isMain()) {
  const config = loadConfig();
  bootstrapDataDir(config);
  const { db, sqlite } = createDb(config.dbPath);
  runMigrations(db);
  sqlite.close();
  console.log('Migrations applied');
}
