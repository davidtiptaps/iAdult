import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..', '..');

export const APP_ENVS = ['dev', 'test', 'staging', 'prod'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

export interface Config {
  appEnv: AppEnv;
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

export const PROD_DATA_DIR = 'C:\\iAdultData';
export const STAGING_DATA_DIR = 'C:\\iAdultData-staging';

const envSchema = z.object({
  APP_ENV: z.enum(APP_ENVS).default('dev'),
  DATA_DIR: z.string().min(1).optional(),
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
});

const DEFAULT_PORTS: Record<AppEnv, number> = { dev: 8787, test: 8787, staging: 8788, prod: 8787 };

/**
 * Normalises a Windows or Linux style path to a comparable string without touching the
 * filesystem: forward slashes, lower case, "." and ".." resolved, no trailing slash.
 * `/mnt/c/...` and `/c/...` (WSL / Git Bash) map to `c:/...`.
 */
export function normalizePathForCompare(p: string): string {
  let s = p.trim().replace(/\\/g, '/').toLowerCase();
  const wsl = /^\/(?:mnt\/)?([a-z])(?=\/|$)/.exec(s);
  if (wsl) s = `${wsl[1]}:${s.slice(wsl[0].length)}`;
  const drive = /^[a-z]:/.exec(s)?.[0] ?? '';
  const rest = s.slice(drive.length);
  const out: string[] = [];
  for (const seg of rest.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return `${drive}${rest.startsWith('/') ? '/' : ''}${out.join('/')}`;
}

/** True when `dir` is the protected folder or lies inside it. */
export function isProtectedDataDir(dir: string): boolean {
  const n = normalizePathForCompare(dir);
  return [PROD_DATA_DIR, STAGING_DATA_DIR].some((protectedDir) => {
    const root = normalizePathForCompare(protectedDir);
    return n === root || n.startsWith(`${root}/`);
  });
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse({
    APP_ENV: env.APP_ENV || undefined,
    DATA_DIR: env.DATA_DIR || undefined,
    PORT: env.PORT || undefined,
  });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${issues}`);
  }
  const appEnv = parsed.data.APP_ENV;
  const defaultDir: Record<AppEnv, string> = {
    dev: path.join(repoRoot, '.data'),
    test: path.join(os.tmpdir(), 'iadult-test'),
    staging: STAGING_DATA_DIR,
    prod: PROD_DATA_DIR,
  };
  const dataDir = parsed.data.DATA_DIR ?? defaultDir[appEnv];
  if ((appEnv === 'dev' || appEnv === 'test') && isProtectedDataDir(dataDir)) {
    throw new Error(
      `Refusing to start: APP_ENV=${appEnv} must never use the prod or staging data folder (${dataDir})`,
    );
  }
  const joined = dataDir.includes('\\') && !dataDir.includes('/') ? path.win32 : path;
  return {
    appEnv,
    dataDir,
    dbPath: joined.join(dataDir, 'iadult.db'),
    port: parsed.data.PORT ?? DEFAULT_PORTS[appEnv],
    host: '127.0.0.1',
    householdId: FIXED_HOUSEHOLD_ID,
    userId: FIXED_USER_ID,
    serverDeviceId: SERVER_DEVICE_ID,
  };
}
