import crypto from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

export const sha256 = (s: string): string => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32): string => crypto.randomBytes(bytes).toString('base64url');

/** Argon2id (the library default algorithm is Argon2id). */
export async function hashSecret(secret: string): Promise<string> {
  return hash(secret, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
}
export async function verifySecret(storedHash: string, secret: string): Promise<boolean> {
  try {
    return await verify(storedHash, secret);
  } catch {
    return false;
  }
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
/** 24 characters from a 32-letter alphabet (120 bits) in six groups, e.g. ABCD-EFGH-... */
export function generateRecoveryCode(): string {
  const bytes = crypto.randomBytes(24);
  let out = '';
  for (let i = 0; i < 24; i++) {
    out += ALPHABET[bytes[i]! % 32];
    if (i % 4 === 3 && i < 23) out += '-';
  }
  return out;
}
export const normalizeRecoveryCode = (code: string): string =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const PIN_PATTERN = /^\d{6,8}$/;
