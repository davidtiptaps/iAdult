import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dataPaths, type Config } from './config.js';

export interface Secrets {
  sessionSecret: string;
  vapid: { publicKey: string; privateKey: string };
  filesKey: Buffer;
  /** Names of secrets that were created on this run (for a log line, never the values). */
  created: string[];
}

function writePrivate(file: string, text: string): void {
  fs.writeFileSync(file, text, { mode: 0o600 });
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    // Windows ignores POSIX modes; the folder ACL of the user profile applies.
  }
}

export function generateVapidKeys(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pub = publicKey.export({ format: 'jwk' });
  const priv = privateKey.export({ format: 'jwk' });
  const raw = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(pub.x as string, 'base64url'),
    Buffer.from(pub.y as string, 'base64url'),
  ]);
  return { publicKey: raw.toString('base64url'), privateKey: priv.d as string };
}

/** Moves a pre-doc-03 database (DATA_DIR/iadult.db) into DATA_DIR/db/iadult.sqlite. Never overwrites. */
function migrateLegacyDb(dataDir: string, dbPath: string): boolean {
  const legacy = path.join(dataDir, 'iadult.db');
  if (fs.existsSync(dbPath) || !fs.existsSync(legacy)) return false;
  for (const suffix of ['', '-wal', '-shm']) {
    if (fs.existsSync(legacy + suffix)) fs.renameSync(legacy + suffix, dbPath + suffix);
  }
  return true;
}

/** Creates DATA_DIR and its sub-folders, moves a legacy DB, and generates missing secrets. */
export function bootstrapDataDir(config: Config): Secrets {
  const dirs = dataPaths(config.dataDir);
  fs.mkdirSync(config.dataDir, { recursive: true });
  for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
  migrateLegacyDb(config.dataDir, config.dbPath);

  const created: string[] = [];
  let sessionSecret = config.sessionSecret;
  if (!sessionSecret) {
    const f = path.join(dirs.keys, 'session-secret.txt');
    if (fs.existsSync(f)) sessionSecret = fs.readFileSync(f, 'utf8').trim();
    else {
      sessionSecret = crypto.randomBytes(32).toString('hex');
      writePrivate(f, sessionSecret + '\n');
      created.push('session secret');
    }
  }

  const vf = path.join(dirs.keys, 'vapid.json');
  let vapid: { publicKey: string; privateKey: string };
  if (fs.existsSync(vf)) vapid = JSON.parse(fs.readFileSync(vf, 'utf8')) as typeof vapid;
  else {
    vapid = generateVapidKeys();
    writePrivate(vf, JSON.stringify(vapid, null, 2) + '\n');
    created.push('VAPID keys');
  }
  const kf = path.join(dirs.keys, 'files.key');
  let filesKey: Buffer;
  if (fs.existsSync(kf)) filesKey = Buffer.from(fs.readFileSync(kf, 'utf8').trim(), 'hex');
  else {
    filesKey = crypto.randomBytes(32);
    writePrivate(kf, filesKey.toString('hex') + '\n');
    created.push('document encryption key');
  }
  return { sessionSecret, vapid, filesKey, created };
}
