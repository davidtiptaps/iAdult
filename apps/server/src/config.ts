import fs from 'node:fs';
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
  /** Always a loopback address: Tailscale Serve is the only way in. */
  host: string;
  /** https://<machine>.<tailnet>.ts.net, used for the Host check and (later) links. */
  publicUrl: string | undefined;
  sessionSecret: string | undefined;
  backupKeepDays: number;
  backupMirrorDir: string | undefined;
  timezone: string;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace';
  /** Built PWA folder served by the same process. */
  webDir: string;
  householdId: string;
  userId: string;
  serverDeviceId: string;
  /** Web Push (VAPID) keys, filled in by the server at start. Undefined in tests. */
  vapid?: { publicKey: string; privateKey: string };
  /** 32-byte key that encrypts sensitive documents at rest (keys/files.key). */
  filesKey?: Buffer;
  /** Largest upload accepted, in MB. */
  maxUploadMb: number;
  /** Escalate an item to the Owner (or its watchers) once overdue by this many days; 0 turns it off. */
  escalationDays: number;
  /** Who hears about an escalation: the Owner, or the item's watchers. */
  escalationTo: 'owner' | 'watchers';
}

/** Pre-doc-04 development data used one fixed household and user; first-run setup adopts them so items are kept. */
export const FIXED_HOUSEHOLD_ID = '01900000-0000-7000-8000-000000000001';
export const FIXED_USER_ID = '01900000-0000-7000-8000-000000000002';
export const SERVER_DEVICE_ID = '01900000-0000-7000-8000-000000000003';

export const PROD_DATA_DIR = 'C:\\iAdultData';
export const STAGING_DATA_DIR = 'C:\\iAdultData-staging';

const envSchema = z.object({
  APP_ENV: z.enum(APP_ENVS).default('dev'),
  DATA_DIR: z.string().min(1).optional(),
  PORT: z.coerce.number().int().min(1).max(65535).optional(),
  BIND_ADDRESS: z.enum(['127.0.0.1', '::1', 'localhost']).default('127.0.0.1'),
  PUBLIC_URL: z
    .string()
    .url()
    .refine((u) => u.startsWith('https://') || u.startsWith('http://localhost'), {
      message: 'must be an https:// URL (Tailscale Serve provides it)',
    })
    .optional(),
  SESSION_SECRET: z.string().min(32, 'must be at least 32 characters').optional(),
  BACKUP_KEEP_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  BACKUP_MIRROR_DIR: z.string().min(1).optional(),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(500).default(50),
  ESCALATION_DAYS: z.coerce.number().int().min(0).max(365).default(3),
  ESCALATION_TO: z.enum(['owner', 'watchers']).default('owner'),
  TIMEZONE: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  WEB_DIR: z.string().min(1).optional(),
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

const DEFAULT_PROTECTED: readonly string[] = [PROD_DATA_DIR, STAGING_DATA_DIR];

/** realpath of the nearest existing ancestor of `p`, with the missing tail appended. */
function realpathOfNearestAncestor(p: string): string {
  const pathMod = /^[a-zA-Z]:|^\\\\/.test(p) ? path.win32 : path;
  let cur = p;
  const tail: string[] = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(cur).replace(/^[\\/]{2}[?.][\\/]/, '');
      return tail.length ? pathMod.join(real, ...tail.reverse()) : real;
    } catch {
      const parent = pathMod.dirname(cur);
      if (parent === cur) return p;
      tail.push(pathMod.basename(cur));
      cur = parent;
    }
  }
}

/**
 * Turns any spelling of a folder (relative, drive-relative `C:dir`, `\\\\?\\` prefix, UNC admin
 * share on this machine, trailing dots or spaces, symlinks/junctions) into one canonical,
 * lower-case, forward-slash string for comparison.
 */
export function canonicalDataDir(dir: string): string {
  let s = dir.trim();
  s = s.replace(/^[\\/]{2}[?.][\\/]/, '');
  s = s.replace(/^UNC[\\/]/i, '\\\\');
  const hosts = [
    'localhost',
    '127\\.0\\.0\\.1',
    '\\[?::1\\]?',
    os.hostname().replace(/[^\w-]/g, ''),
  ]
    .filter(Boolean)
    .join('|');
  const unc = new RegExp(`^[\\\\/]{2}(?:${hosts})[\\\\/]([a-z])\\$(?:[\\\\/]+(.*))?$`, 'i').exec(s);
  if (unc) s = `${unc[1]}:\\${unc[2] ?? ''}`;
  const winLike = /^[a-zA-Z]:|^[\\/]{2}|\\/.test(s);
  if (winLike) {
    s = s
      .split(/[\\/]/)
      .map((seg) => (seg === '.' || seg === '..' ? seg : seg.replace(/[. ]+$/, '')))
      .join('\\');
    // Drive-relative "C:dir" depends on the cwd of that drive; treat it as "C:\dir" (conservative).
    s = path.win32.resolve(s.replace(/^([a-zA-Z]:)(?![\\/])/, '$1\\'));
  } else {
    s = path.resolve(s);
  }
  return normalizePathForCompare(realpathOfNearestAncestor(s));
}

/** True when `dir` is one of the protected folders or lies inside one (by any spelling). */
export function isProtectedDataDir(
  dir: string,
  roots: readonly string[] = DEFAULT_PROTECTED,
): boolean {
  const candidates = new Set([normalizePathForCompare(dir), canonicalDataDir(dir)]);
  return roots.some((protectedDir) => {
    const rootForms = new Set([
      normalizePathForCompare(protectedDir),
      canonicalDataDir(protectedDir),
    ]);
    for (const root of rootForms) {
      for (const n of candidates) {
        if (n === root || n.startsWith(`${root}/`)) return true;
      }
    }
    return false;
  });
}

/** Throws if `dir` is a data folder that `appEnv` must never use. */
export function assertDataDirAllowed(dir: string, appEnv: AppEnv, roots?: readonly string[]): void {
  const forbidden =
    roots ??
    (appEnv === 'prod'
      ? [STAGING_DATA_DIR]
      : appEnv === 'staging'
        ? [PROD_DATA_DIR]
        : DEFAULT_PROTECTED);
  if (isProtectedDataDir(dir, forbidden)) {
    throw new Error(
      `Refusing to start: APP_ENV=${appEnv} must never use another environment's data folder (${dir})`,
    );
  }
}

/** Folders inside DATA_DIR. Everything the server needs to restore itself lives here. */
export function dataPaths(dataDir: string) {
  const j = dataDir.includes('\\') && !dataDir.includes('/') ? path.win32 : path;
  return {
    db: j.join(dataDir, 'db'),
    files: j.join(dataDir, 'files'),
    backups: j.join(dataDir, 'backups'),
    keys: j.join(dataDir, 'keys'),
    logs: j.join(dataDir, 'logs'),
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse({
    APP_ENV: env.APP_ENV || undefined,
    DATA_DIR: env.DATA_DIR || undefined,
    PORT: env.PORT || undefined,
    BIND_ADDRESS: env.BIND_ADDRESS || undefined,
    PUBLIC_URL: env.PUBLIC_URL || undefined,
    SESSION_SECRET: env.SESSION_SECRET || undefined,
    BACKUP_KEEP_DAYS: env.BACKUP_KEEP_DAYS || undefined,
    BACKUP_MIRROR_DIR: env.BACKUP_MIRROR_DIR || undefined,
    MAX_UPLOAD_MB: env.MAX_UPLOAD_MB || undefined,
    ESCALATION_DAYS: env.ESCALATION_DAYS || undefined,
    ESCALATION_TO: env.ESCALATION_TO || undefined,
    TIMEZONE: env.TIMEZONE || undefined,
    LOG_LEVEL: env.LOG_LEVEL || undefined,
    WEB_DIR: env.WEB_DIR || undefined,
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
    prod: process.platform === 'win32' ? PROD_DATA_DIR : '/var/lib/iadult',
  };
  const dataDir = parsed.data.DATA_DIR ?? defaultDir[appEnv];
  assertDataDirAllowed(dataDir, appEnv);
  const joined = dataDir.includes('\\') && !dataDir.includes('/') ? path.win32 : path;
  return {
    appEnv,
    dataDir,
    dbPath: joined.join(dataDir, 'db', 'iadult.sqlite'),
    port: parsed.data.PORT ?? DEFAULT_PORTS[appEnv],
    host: parsed.data.BIND_ADDRESS,
    publicUrl: parsed.data.PUBLIC_URL?.replace(/\/+$/, ''),
    sessionSecret: parsed.data.SESSION_SECRET,
    backupKeepDays: parsed.data.BACKUP_KEEP_DAYS,
    backupMirrorDir: parsed.data.BACKUP_MIRROR_DIR,
    maxUploadMb: parsed.data.MAX_UPLOAD_MB,
    escalationDays: parsed.data.ESCALATION_DAYS,
    escalationTo: parsed.data.ESCALATION_TO,
    timezone: parsed.data.TIMEZONE ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    logLevel: parsed.data.LOG_LEVEL,
    webDir: parsed.data.WEB_DIR ?? path.join(repoRoot, 'apps', 'web', 'dist'),
    householdId: FIXED_HOUSEHOLD_ID,
    userId: FIXED_USER_ID,
    serverDeviceId: SERVER_DEVICE_ID,
  };
}
