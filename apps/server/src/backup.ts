import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { Database } from 'better-sqlite3';
import BetterSqlite3 from 'better-sqlite3';
import { dataPaths, type Config } from './config.js';
import { migrationsFolder } from './db/migrate.js';
import { readVersion } from './version.js';

export interface ManifestFile {
  path: string; // forward slashes, relative to the backup folder
  size: number;
  sha256: string;
}
export interface Manifest {
  format: 1;
  createdAt: string;
  appVersion: string;
  migrations: number;
  files: ManifestFile[];
}
export interface BackupResult {
  folder: string;
  name: string;
  bytes: number;
  createdAt: string;
  mirrored: boolean;
}

const DAY_DIR = /^\d{4}-\d{2}-\d{2}$/;
const MANIFEST = 'manifest.json';
/** What goes into a backup: the DB snapshot is made separately; these folders are copied as they are. */
const COPIED = ['files', 'keys'] as const;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
export function dayName(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function* walk(dir: string, base = dir): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(full, base);
    else if (e.isFile()) yield path.relative(base, full).split(path.sep).join('/');
  }
}

export function sha256File(file: string): string {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(1 << 20);
    for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  return h.digest('hex');
}

export function countJournalMigrations(): number {
  const j = JSON.parse(
    fs.readFileSync(path.join(migrationsFolder, 'meta', '_journal.json'), 'utf8'),
  ) as { entries: unknown[] };
  return j.entries.length;
}

export function appliedMigrations(sqlite: Database): number {
  try {
    return (sqlite.prepare('select count(*) as n from __drizzle_migrations').get() as { n: number })
      .n;
  } catch {
    return 0;
  }
}

function removeDir(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/**
 * Consistent snapshot of the running database (SQLite online backup) plus the files and keys folders,
 * written to <backups>/YYYY-MM-DD/ with a checksum manifest. A second run on the same day replaces it.
 */
export async function createBackup(
  sqlite: Database,
  config: Config,
  now: Date = new Date(),
): Promise<BackupResult> {
  const backupsDir = dataPaths(config.dataDir).backups;
  fs.mkdirSync(backupsDir, { recursive: true });
  const name = dayName(now);
  const tmp = path.join(backupsDir, `.tmp-${name}-${process.pid}`);
  removeDir(tmp);
  fs.mkdirSync(path.join(tmp, 'db'), { recursive: true });
  try {
    await sqlite.backup(path.join(tmp, 'db', 'iadult.sqlite'));
    const dirs = dataPaths(config.dataDir);
    for (const sub of COPIED) {
      const src = dirs[sub];
      if (fs.existsSync(src)) fs.cpSync(src, path.join(tmp, sub), { recursive: true });
    }
    const files: ManifestFile[] = [];
    let bytes = 0;
    for (const rel of walk(tmp)) {
      const full = path.join(tmp, ...rel.split('/'));
      const size = fs.statSync(full).size;
      bytes += size;
      files.push({ path: rel, size, sha256: sha256File(full) });
    }
    const manifest: Manifest = {
      format: 1,
      createdAt: now.toISOString(),
      appVersion: readVersion(),
      migrations: appliedMigrations(sqlite),
      files,
    };
    fs.writeFileSync(path.join(tmp, MANIFEST), JSON.stringify(manifest, null, 2));
    const target = path.join(backupsDir, name);
    removeDir(target);
    fs.renameSync(tmp, target);

    let mirrored = false;
    if (config.backupMirrorDir) {
      const mirrorTarget = path.join(config.backupMirrorDir, name);
      removeDir(mirrorTarget);
      fs.mkdirSync(config.backupMirrorDir, { recursive: true });
      fs.cpSync(target, mirrorTarget, { recursive: true });
      mirrored = true;
    }
    pruneBackups(backupsDir, config.backupKeepDays, now);
    if (config.backupMirrorDir) pruneBackups(config.backupMirrorDir, config.backupKeepDays, now);
    return { folder: target, name, bytes, createdAt: manifest.createdAt, mirrored };
  } catch (err) {
    removeDir(tmp);
    throw err;
  }
}

/** Deletes dated backup folders older than keepDays. Other folders (pre-migration-*, etc.) are left alone. */
export function pruneBackups(dir: string, keepDays: number, now: Date = new Date()): string[] {
  const removed: string[] = [];
  if (!fs.existsSync(dir)) return removed;
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - keepDays);
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || !DAY_DIR.test(e.name)) continue;
    const [y, m, d] = e.name.split('-').map(Number) as [number, number, number];
    if (new Date(y, m - 1, d) < cutoff) {
      removeDir(path.join(dir, e.name));
      removed.push(e.name);
    }
  }
  return removed;
}

export function readManifest(folder: string): Manifest {
  const file = path.join(folder, MANIFEST);
  if (!fs.existsSync(file)) throw new Error(`Not a backup folder (no ${MANIFEST}): ${folder}`);
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Manifest;
}

/** Returns a list of problems (empty = every file present with the right size and checksum). */
export function verifyBackup(folder: string): string[] {
  const problems: string[] = [];
  const m = readManifest(folder);
  for (const f of m.files) {
    const full = path.join(folder, ...f.path.split('/'));
    if (!fs.existsSync(full)) {
      problems.push(`missing: ${f.path}`);
      continue;
    }
    if (fs.statSync(full).size !== f.size || sha256File(full) !== f.sha256) {
      problems.push(`checksum mismatch: ${f.path}`);
    }
  }
  const known = new Set(m.files.map((f) => f.path));
  for (const rel of walk(folder)) {
    if (rel !== MANIFEST && !known.has(rel)) problems.push(`unexpected file: ${rel}`);
  }
  return problems;
}

/** Newest dated backup that has a manifest, or null. */
export function latestBackup(
  backupsDir: string,
): { name: string; createdAt: string; bytes: number } | null {
  if (!fs.existsSync(backupsDir)) return null;
  const names = fs
    .readdirSync(backupsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && DAY_DIR.test(e.name))
    .map((e) => e.name)
    .sort()
    .reverse();
  for (const name of names) {
    try {
      const m = readManifest(path.join(backupsDir, name));
      return { name, createdAt: m.createdAt, bytes: m.files.reduce((a, f) => a + f.size, 0) };
    } catch {
      // incomplete folder: try the previous day
    }
  }
  return null;
}

export function isServerUp(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ port, host });
    const done = (up: boolean) => {
      s.destroy();
      resolve(up);
    };
    s.setTimeout(1500, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

export interface RestoreResult {
  restoredFrom: string;
  setAside: string | null;
}

/**
 * Restores a backup folder into DATA_DIR. Refuses while the server is running or when the checksum
 * manifest does not match. Existing db/files/keys are moved to DATA_DIR/restore-previous-<time>/,
 * never deleted. Without `replace`, it refuses when a database already exists.
 */
export async function restoreBackup(
  folder: string,
  config: Config,
  opts: { replace?: boolean } = {},
): Promise<RestoreResult> {
  if (await isServerUp(config.port)) {
    throw new Error(`The server is running on port ${config.port}. Stop it before restoring.`);
  }
  const problems = verifyBackup(folder);
  if (problems.length) throw new Error(`Backup failed verification:\n  ${problems.join('\n  ')}`);

  const dirs = dataPaths(config.dataDir);
  fs.mkdirSync(config.dataDir, { recursive: true });
  const hasData = fs.existsSync(config.dbPath);
  if (hasData && !opts.replace) {
    throw new Error(
      `A database already exists in ${config.dataDir}. Use --replace to move it aside and restore over it.`,
    );
  }
  let setAside: string | null = null;
  if (hasData) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    setAside = path.join(config.dataDir, `restore-previous-${stamp}`);
    fs.mkdirSync(setAside, { recursive: true });
    for (const sub of ['db', ...COPIED] as const) {
      if (fs.existsSync(dirs[sub])) fs.renameSync(dirs[sub], path.join(setAside, sub));
    }
  }
  for (const sub of ['db', ...COPIED] as const) {
    fs.mkdirSync(dirs[sub], { recursive: true });
    const src = path.join(folder, sub);
    if (fs.existsSync(src)) fs.cpSync(src, dirs[sub], { recursive: true });
  }
  for (const d of [dirs.backups, dirs.logs]) fs.mkdirSync(d, { recursive: true });
  return { restoredFrom: folder, setAside };
}

export interface DoctorReport {
  problems: string[];
  notes: string[];
}

/** Read-only health check of DATA_DIR. Zero problems = ready to run. */
export function doctor(config: Config): DoctorReport {
  const problems: string[] = [];
  const notes: string[] = [];
  const dirs = dataPaths(config.dataDir);
  for (const [k, d] of Object.entries(dirs)) {
    if (!fs.existsSync(d)) problems.push(`missing folder: ${k} (${d})`);
  }
  for (const k of ['session-secret.txt', 'vapid.json', 'files.key']) {
    if (
      !fs.existsSync(path.join(dirs.keys, k)) &&
      !(k === 'session-secret.txt' && config.sessionSecret)
    ) {
      problems.push(`missing key: keys/${k}`);
    }
  }
  if (!fs.existsSync(config.dbPath)) {
    problems.push(`database not found: ${config.dbPath}`);
  } else {
    const db = new BetterSqlite3(config.dbPath, { readonly: true, fileMustExist: true });
    try {
      const integrity = db.pragma('integrity_check', { simple: true });
      if (integrity !== 'ok')
        problems.push(`database integrity check failed: ${String(integrity)}`);
      const applied = appliedMigrations(db);
      const expected = countJournalMigrations();
      if (applied < expected)
        problems.push(
          `schema is behind: ${applied} of ${expected} migrations applied (start the server to migrate)`,
        );
      if (applied > expected)
        problems.push(
          `schema is newer than this program: ${applied} migrations applied, program knows ${expected}`,
        );
      const fk = db.pragma('foreign_key_check') as unknown[];
      if (fk.length) problems.push(`${fk.length} foreign key violation(s)`);
      // Every file the database knows about must exist on disk.
      if (applied >= expected) {
        const rows = db.prepare('select id, stored_hash as h from files').all() as Array<{ id: string; h: string }>;
        let missing = 0;
        for (const r of rows) {
          if (!fs.existsSync(path.join(dirs.files, r.h.slice(0, 2), r.h))) missing++;
        }
        if (missing) problems.push(`${missing} document file(s) are missing from the files folder`);
        notes.push(`${rows.length} document file record(s) checked against the files folder`);
      }
    } finally {
      db.close();
    }
  }
  // Uploaded files are content-addressed: each file name must equal its SHA-256.
  if (fs.existsSync(dirs.files)) {
    let n = 0;
    for (const rel of walk(dirs.files)) {
      n++;
      const base = path.basename(rel);
      if (
        /^[0-9a-f]{64}$/.test(base) &&
        sha256File(path.join(dirs.files, ...rel.split('/'))) !== base
      ) {
        problems.push(`file content does not match its name: files/${rel}`);
      }
    }
    notes.push(`${n} uploaded file(s) checked`);
  }
  const last = latestBackup(dirs.backups);
  if (!last) notes.push('No backup yet.');
  else {
    const problemsB = verifyBackup(path.join(dirs.backups, last.name));
    for (const p of problemsB) problems.push(`latest backup ${last.name}: ${p}`);
    const ageH = (Date.now() - Date.parse(last.createdAt)) / 3_600_000;
    if (ageH > 36) problems.push(`last backup is ${Math.round(ageH)} hours old (over 36)`);
    else notes.push(`latest backup ${last.name}, ${Math.round(last.bytes / 1024)} KB`);
  }
  return { problems, notes };
}

/** Takes a copy of the database file before pending migrations run. Returns the folder, or null if nothing pending. */
export function preMigrationBackup(config: Config, now: Date = new Date()): string | null {
  if (!fs.existsSync(config.dbPath)) return null;
  const db = new BetterSqlite3(config.dbPath, { fileMustExist: true });
  try {
    if (appliedMigrations(db) >= countJournalMigrations()) return null;
    const dir = path.join(
      dataPaths(config.dataDir).backups,
      `pre-migration-${now.toISOString().replace(/[:.]/g, '-')}`,
    );
    fs.mkdirSync(dir, { recursive: true });
    db.pragma('wal_checkpoint(TRUNCATE)');
    fs.copyFileSync(config.dbPath, path.join(dir, 'iadult.sqlite'));
    return dir;
  } finally {
    db.close();
  }
}
