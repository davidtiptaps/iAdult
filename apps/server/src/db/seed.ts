import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { v7 as uuidv7 } from 'uuid';
import { loadConfig, type Config } from '../config.js';
import { createDb, type Db } from './client.js';
import { runMigrations } from './migrate.js';
import { households, items, users } from './schema.js';

/** Ensures the fixed household and user exist (TODO doc 04: replaced by real auth). */
export function ensureOwner(db: Db, config: Config): void {
  const now = new Date().toISOString();
  db.insert(households)
    .values({ id: config.householdId, name: 'Demo household', createdAt: now })
    .onConflictDoNothing()
    .run();
  db.insert(users)
    .values({
      id: config.userId,
      householdId: config.householdId,
      name: 'Demo user',
      createdAt: now,
    })
    .onConflictDoNothing()
    .run();
}

export function seed(db: Db, config: Config): void {
  ensureOwner(db, config);
  const now = new Date().toISOString();
  const base = {
    householdId: config.householdId,
    userId: config.userId,
    notes: null,
    status: 'active',
    custom: {},
    pinned: false,
    createdAt: now,
    updatedAt: now,
    version: 1,
    deviceId: config.serverDeviceId,
  };
  db.insert(items)
    .values([
      {
        ...base,
        id: uuidv7(),
        type: 'vehicle',
        title: 'Family car',
        tags: ['car'],
        data: { make: 'Toyota' },
      },
      { ...base, id: uuidv7(), type: 'document', title: 'Passport', tags: ['id'], data: {} },
    ])
    .run();
}

function isMain(): boolean {
  return (
    process.argv[1] !== undefined &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  );
}

if (isMain()) {
  const config = loadConfig();
  fs.mkdirSync(config.dataDir, { recursive: true });
  const { db, sqlite } = createDb(config.dbPath);
  runMigrations(db);
  seed(db, config);
  sqlite.close();
  console.log('Seeded demo household, user and 2 items');
}
