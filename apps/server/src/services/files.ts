import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { dataPaths } from '../config.js';

const sha256 = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');

/** AES-256-GCM. Layout: 12-byte nonce, ciphertext, 16-byte tag. */
export function encryptBytes(key: Buffer, plain: Buffer): Buffer {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, body, c.getAuthTag()]);
}

export function decryptBytes(key: Buffer, stored: Buffer): Buffer {
  const iv = stored.subarray(0, 12);
  const tag = stored.subarray(stored.length - 16);
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(stored.subarray(12, stored.length - 16)), d.final()]);
}

export const filePath = (dataDir: string, storedHash: string) =>
  path.join(dataPaths(dataDir).files, storedHash.slice(0, 2), storedHash);

/** Writes the bytes (encrypted when sensitive) under their own hash. Returns what to store in the database. */
export function storeBytes(dataDir: string, key: Buffer | undefined, plain: Buffer, sensitive: boolean) {
  if (sensitive && !key) throw new Error('No encryption key is configured');
  const stored = sensitive ? encryptBytes(key!, plain) : plain;
  const storedHash = sha256(stored);
  const dest = filePath(dataDir, storedHash);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!fs.existsSync(dest)) {
    const tmp = `${dest}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, stored, { mode: 0o600 });
    fs.renameSync(tmp, dest);
  }
  return { contentHash: sha256(plain), storedHash, size: plain.length };
}

export function readBytes(dataDir: string, key: Buffer | undefined, storedHash: string, sensitive: boolean): Buffer | null {
  const f = filePath(dataDir, storedHash);
  if (!fs.existsSync(f)) return null;
  const raw = fs.readFileSync(f);
  if (!sensitive) return raw;
  if (!key) throw new Error('No encryption key is configured');
  return decryptBytes(key, raw);
}

const THUMB_SIDE = 240;
const THUMB_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/**
 * A small JPEG preview of an image, made once and kept next to the file as <storedHash>.thumb.
 * Sensitive files and non-images (PDFs) get none: the client shows an icon instead.
 */
export async function getThumbnail(dataDir: string, key: Buffer | undefined, storedHash: string, mime: string, sensitive: boolean): Promise<Buffer | null> {
  if (sensitive || !THUMB_TYPES.has(mime)) return null;
  const cache = `${filePath(dataDir, storedHash)}.thumb`;
  if (fs.existsSync(cache)) return fs.readFileSync(cache);
  const src = readBytes(dataDir, key, storedHash, false);
  if (!src) return null;
  try {
    const out = await sharp(src).rotate().resize(THUMB_SIDE, THUMB_SIDE, { fit: 'cover' }).jpeg({ quality: 70 }).toBuffer();
    fs.writeFileSync(cache, out, { mode: 0o600 });
    return out;
  } catch {
    return null;
  }
}
