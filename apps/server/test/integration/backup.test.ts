import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createBackup,
  doctor,
  preMigrationBackup,
  pruneBackups,
  restoreBackup,
  verifyBackup,
} from '../../src/backup.js';
import { bootstrapDataDir } from '../../src/bootstrap.js';
import { dataPaths, loadConfig, type Config } from '../../src/config.js';
import { createDb } from '../../src/db/client.js';
import { runMigrations } from '../../src/db/migrate.js';
import { startScheduler, type SchedulerState } from '../../src/scheduler.js';

const tmp: string[] = [];
const closers: Array<() => void> = [];
afterEach(() => {
  for (const c of closers.splice(0)) c();
  for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 });
});

function makeConfig(extra: Record<string, string> = {}): Config {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-bk-'));
  tmp.push(root);
  return loadConfig({ APP_ENV: 'test', DATA_DIR: path.join(root, 'data'), ...extra });
}

/** A real data folder with migrations applied, one item row and one uploaded file. */
function seedDataDir(config: Config) {
  bootstrapDataDir(config);
  const { db, sqlite } = createDb(config.dbPath, 'test');
  runMigrations(db);
  sqlite.exec(`insert into households(id,name,created_at) values('h1','Home','t');
    insert into users(id,household_id,name,created_at) values('u1','h1','Owner','t');
    insert into items(id,household_id,user_id,type,title,tags,data,custom,pinned,created_at,updated_at,version,device_id)
    values('i1','h1','u1','vehicle','Car','[]','{}','{"colour":"red"}',0,'t','t',1,'d1')`);
  const content = Buffer.from('invoice bytes');
  const sha = crypto.createHash('sha256').update(content).digest('hex');
  fs.writeFileSync(path.join(dataPaths(config.dataDir).files, sha), content);
  return sqlite;
}

describe('backup and restore round trip', () => {
  it('snapshots, verifies, and restores into a fresh folder (custom fields and files intact)', async () => {
    const src = makeConfig();
    const sqlite = seedDataDir(src);
    const result = await createBackup(sqlite, src, new Date(2026, 11, 14, 3, 0));
    sqlite.close();
    expect(result.name).toBe('2026-12-14');
    expect(verifyBackup(result.folder)).toEqual([]);

    const dst = makeConfig();
    const r = await restoreBackup(result.folder, dst);
    expect(r.setAside).toBeNull();
    const db = new BetterSqlite3(dst.dbPath, { readonly: true });
    const row = db.prepare("select title, custom from items where id='i1'").get() as {
      title: string;
      custom: string;
    };
    db.close();
    expect(row.title).toBe('Car');
    expect(JSON.parse(row.custom)).toEqual({ colour: 'red' });
    expect(
      fs.readFileSync(
        path.join(
          dataPaths(dst.dataDir).files,
          crypto.createHash('sha256').update('invoice bytes').digest('hex'),
        ),
        'utf8',
      ),
    ).toBe('invoice bytes');
    expect(fs.existsSync(path.join(dataPaths(dst.dataDir).keys, 'vapid.json'))).toBe(true);
    expect(doctor(dst).problems).toEqual([]);
  });

  it('detects a tampered backup and refuses to restore it', async () => {
    const src = makeConfig();
    const sqlite = seedDataDir(src);
    const r = await createBackup(sqlite, src);
    sqlite.close();
    fs.appendFileSync(path.join(r.folder, 'db', 'iadult.sqlite'), 'x');
    expect(verifyBackup(r.folder).join()).toContain('checksum mismatch');
    await expect(restoreBackup(r.folder, makeConfig())).rejects.toThrow(/verification/);
  });

  it('refuses while the server is up, and refuses to overwrite data without --replace', async () => {
    const src = makeConfig();
    const sqlite = seedDataDir(src);
    const r = await createBackup(sqlite, src);
    sqlite.close();

    const listener = net.createServer().listen(0, '127.0.0.1');
    await new Promise((res) => listener.once('listening', res));
    closers.push(() => listener.close());
    const port = (listener.address() as net.AddressInfo).port;
    const busy = loadConfig({
      APP_ENV: 'test',
      DATA_DIR: makeConfig().dataDir,
      PORT: String(port),
    });
    await expect(restoreBackup(r.folder, busy)).rejects.toThrow(/running/);

    await expect(restoreBackup(r.folder, src)).rejects.toThrow(/--replace|replace/);
    const done = await restoreBackup(r.folder, src, { replace: true });
    expect(done.setAside && fs.existsSync(path.join(done.setAside, 'db', 'iadult.sqlite'))).toBe(
      true,
    );
  });

  it('copies to the mirror folder and prunes backups older than the keep window', async () => {
    const mirror = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-mirror-'));
    tmp.push(mirror);
    const src = makeConfig({ BACKUP_MIRROR_DIR: mirror, BACKUP_KEEP_DAYS: '3' });
    const sqlite = seedDataDir(src);
    const backups = dataPaths(src.dataDir).backups;
    fs.mkdirSync(path.join(backups, '2026-12-01'));
    fs.mkdirSync(path.join(backups, 'pre-migration-x'));
    const r = await createBackup(sqlite, src, new Date(2026, 11, 14, 3, 0));
    sqlite.close();
    expect(r.mirrored).toBe(true);
    expect(verifyBackup(path.join(mirror, '2026-12-14'))).toEqual([]);
    expect(fs.existsSync(path.join(backups, '2026-12-01'))).toBe(false);
    expect(fs.existsSync(path.join(backups, 'pre-migration-x'))).toBe(true);
    expect(pruneBackups(backups, 3, new Date(2026, 11, 14))).toEqual([]);
  });
});

describe('doctor and migrations', () => {
  it('reports problems for a missing key and a corrupted content-addressed file', () => {
    const c = makeConfig();
    seedDataDir(c).close();
    expect(doctor(c).problems).toEqual([]);
    fs.rmSync(path.join(dataPaths(c.dataDir).keys, 'vapid.json'));
    const real = 'b'.repeat(64);
    fs.writeFileSync(path.join(dataPaths(c.dataDir).files, real), 'not matching');
    const problems = doctor(c).problems.join('\n');
    expect(problems).toContain('keys/vapid.json');
    expect(problems).toContain('does not match its name');
  });

  it('migrates up from empty, and copies the database first only when migrations are pending', () => {
    const c = makeConfig();
    bootstrapDataDir(c);
    expect(preMigrationBackup(c)).toBeNull(); // no database yet
    const old = new BetterSqlite3(c.dbPath);
    old.exec('create table legacy(x)');
    old.close();
    const copy = preMigrationBackup(c);
    expect(copy && fs.existsSync(path.join(copy, 'iadult.sqlite'))).toBe(true);
    const { db, sqlite } = createDb(c.dbPath, 'test');
    runMigrations(db);
    sqlite.close();
    expect(preMigrationBackup(c)).toBeNull(); // up to date
  });
});

describe('nightly scheduler', () => {
  it('runs once after 03:00, skips before it, and records the last backup', async () => {
    const c = makeConfig();
    const sqlite = seedDataDir(c);
    const state: SchedulerState = {
      lastBackupAt: null,
      lastBackupBytes: null,
      lastBackupError: null,
      schedulerLastTick: null,
      queueDepth: 0,
    };
    let now = new Date(2026, 11, 14, 2, 30);
    const log = { info() {}, error() {} } as never;
    const job = startScheduler(sqlite, c, state, log, () => now);
    closers.push(() => job.stop());
    await job.tick();
    expect(state.lastBackupAt).toBeNull();
    expect(state.schedulerLastTick).not.toBeNull();
    now = new Date(2026, 11, 14, 3, 1);
    await job.tick();
    const first = state.lastBackupAt;
    expect(first).not.toBeNull();
    now = new Date(2026, 11, 14, 9, 0);
    await job.tick();
    expect(state.lastBackupAt).toBe(first);
    now = new Date(2026, 11, 15, 8, 0); // laptop was asleep at 03:00: catches up
    await job.tick();
    expect(state.lastBackupAt).not.toBe(first);
    sqlite.close();
  });
});
