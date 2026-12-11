import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');

export interface Config {
  dataDir: string;
  dbPath: string;
  port: number;
  host: string;
  householdId: string;
  userId: string;
  serverDeviceId: string;
}

/** TODO (doc 04): replace the fixed household/user with real auth and households. */
export const FIXED_HOUSEHOLD_ID = '01900000-0000-7000-8000-000000000001';
export const FIXED_USER_ID = '01900000-0000-7000-8000-000000000002';
export const SERVER_DEVICE_ID = '01900000-0000-7000-8000-000000000003';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const dataDir = env.DATA_DIR ?? path.join(repoRoot, '.data');
  const port = env.PORT ? Number(env.PORT) : 8787;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  return {
    dataDir,
    dbPath: path.join(dataDir, 'iadult.db'),
    port,
    host: '127.0.0.1',
    householdId: FIXED_HOUSEHOLD_ID,
    userId: FIXED_USER_ID,
    serverDeviceId: SERVER_DEVICE_ID,
  };
}
