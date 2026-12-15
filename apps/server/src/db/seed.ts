import path from 'node:path';
import { eq } from 'drizzle-orm';
import { fileURLToPath } from 'node:url';
import { fixedClock, seededRandom } from '@iadult/shared/testing';
import { bootstrapDataDir } from '../bootstrap.js';
import { isProtectedDataDir, loadConfig, type Config } from '../config.js';
import { createDb, type Db } from './client.js';
import { runMigrations } from './migrate.js';
import { hashSync } from '@node-rs/argon2';
import { defaultPrefs } from '../services/notifications.js';
import { households, items, userPrefs, users } from './schema.js';

/** Ensures the fixed household and user exist (TODO doc 04: replaced by real auth). */
export const DEMO_PIN = '123456';

export function ensureOwner(db: Db, config: Config, now = new Date().toISOString()): void {
  db.insert(households)
    .values({ id: config.householdId, name: 'Demo household', createdAt: now })
    .onConflictDoNothing()
    .run();
  db.insert(users)
    .values({
      id: config.userId,
      householdId: config.householdId,
      name: 'Demo user',
      initials: 'DU',
      role: 'owner',
      status: 'active',
      pinHash: hashSync(DEMO_PIN),
      createdAt: now,
    })
    .onConflictDoNothing()
    .run();
  db.insert(userPrefs)
    .values({ userId: config.userId, ...defaultPrefs() })
    .onConflictDoNothing()
    .run();
}

export const SEED_CLOCK_ISO = '2026-01-15T09:00:00.000Z';
export const SEED_RANDOM_SEED = 20260115;

const SEED_ITEMS: ReadonlyArray<{
  type: string;
  title: string;
  tags: string[];
  dueInDays?: number;
}> = [
  { type: 'vehicle', title: 'Family car', tags: ['car', 'insurance'], dueInDays: 30 },
  { type: 'document', title: 'Passport', tags: ['id'], dueInDays: 200 },
  { type: 'document', title: 'Driving licence', tags: ['id', 'car'], dueInDays: 90 },
  { type: 'home', title: 'Boiler service', tags: ['home'], dueInDays: 14 },
  { type: 'home', title: 'Smoke alarm batteries', tags: ['home', 'safety'], dueInDays: 7 },
  { type: 'health', title: 'Dentist check-up', tags: ['health'], dueInDays: 45 },
  { type: 'health', title: 'Vaccination record', tags: ['health', 'id'] },
  { type: 'finance', title: 'Home insurance renewal', tags: ['insurance'], dueInDays: 60 },
  { type: 'finance', title: 'Tax return', tags: ['tax'], dueInDays: 120 },
  { type: 'pet', title: 'Dog vaccinations', tags: ['pet', 'health'], dueInDays: 21 },
];

/**
 * Deterministic demo data: seededRandom ids and a fixed clock, so two runs give identical rows.
 * Idempotent: existing rows are left untouched. Refuses to run in prod or staging.
 */
export function seed(db: Db, config: Config): void {
  if (
    config.appEnv === 'prod' ||
    config.appEnv === 'staging' ||
    isProtectedDataDir(config.dataDir)
  ) {
    throw new Error(
      `Refusing to seed: APP_ENV is ${config.appEnv} or the data folder is protected`,
    );
  }
  const clock = fixedClock(SEED_CLOCK_ISO);
  const rng = seededRandom(SEED_RANDOM_SEED);
  const now = clock.now().toISOString();
  ensureOwner(db, config, now);
  db.insert(users)
    .values({
      id: rng.uuid(),
      householdId: config.householdId,
      name: 'Demo partner',
      initials: 'DP',
      color: '#0d9488',
      role: 'adult',
      status: 'active',
      pinHash: hashSync(DEMO_PIN),
      createdAt: now,
    })
    .onConflictDoNothing()
    .run();
  const partner = db.select({ id: users.id }).from(users).where(eq(users.name, 'Demo partner')).get();
  if (partner) {
    db.insert(userPrefs).values({ userId: partner.id, ...defaultPrefs() }).onConflictDoNothing().run();
  }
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
    .values(
      SEED_ITEMS.map((it) => ({
        ...base,
        id: rng.uuid(),
        type: it.type,
        title: it.title,
        tags: it.tags,
        data:
          it.dueInDays === undefined
            ? {}
            : {
                dueDate: new Date(clock.now().getTime() + it.dueInDays * 86_400_000)
                  .toISOString()
                  .slice(0, 10),
              },
      })),
    )
    .onConflictDoNothing()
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
  bootstrapDataDir(config);
  const { db, sqlite } = createDb(config.dbPath);
  runMigrations(db);
  seed(db, config);
  sqlite.close();
  console.log(`Seeded demo household, 2 users (PIN ${DEMO_PIN}) and 10 items`);
}
