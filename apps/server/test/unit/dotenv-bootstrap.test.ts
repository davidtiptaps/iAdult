import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bootstrapDataDir } from '../../src/bootstrap.js';
import { dataPaths, loadConfig } from '../../src/config.js';
import { loadDotenvFile, parseDotenv } from '../../src/dotenv.js';

const tmp: string[] = [];
afterEach(() => {
  for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});
function tempDir(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-boot-'));
  tmp.push(d);
  return d;
}

describe('parseDotenv', () => {
  it('handles comments, quotes and blank values', () => {
    expect(parseDotenv('# c\nA=1\nB="two words"\nC=\nD=x # note\n﻿')).toEqual({
      A: '1',
      B: 'two words',
      C: '',
      D: 'x',
    });
  });
  it('does not override variables that are already set', () => {
    const d = tempDir();
    fs.writeFileSync(path.join(d, '.env'), 'PORT=1111\nLOG_LEVEL=debug\n');
    const env: NodeJS.ProcessEnv = { PORT: '2222' };
    expect(loadDotenvFile(path.join(d, '.env'), env)).toBe(true);
    expect(env.PORT).toBe('2222');
    expect(env.LOG_LEVEL).toBe('debug');
    expect(loadDotenvFile(path.join(d, 'missing.env'), env)).toBe(false);
  });
});

describe('config validation', () => {
  it('rejects a non-loopback BIND_ADDRESS and a non-https PUBLIC_URL', () => {
    expect(() => loadConfig({ APP_ENV: 'test', BIND_ADDRESS: '0.0.0.0' })).toThrow(/BIND_ADDRESS/);
    expect(() =>
      loadConfig({ APP_ENV: 'test', PUBLIC_URL: 'http://tiptap.example.ts.net' }),
    ).toThrow(/PUBLIC_URL/);
    expect(() => loadConfig({ APP_ENV: 'test', SESSION_SECRET: 'short' })).toThrow(
      /SESSION_SECRET/,
    );
  });
  it('accepts a valid tailnet setup and applies defaults', () => {
    const c = loadConfig({
      APP_ENV: 'test',
      PUBLIC_URL: 'https://tiptap.tail1234.ts.net/',
      BACKUP_KEEP_DAYS: '14',
    });
    expect(c.publicUrl).toBe('https://tiptap.tail1234.ts.net');
    expect(c.backupKeepDays).toBe(14);
    expect(c.host).toBe('127.0.0.1');
    expect(c.logLevel).toBe('info');
  });
});

describe('bootstrapDataDir', () => {
  it('creates folders and secrets once, and keeps them on the second run', () => {
    const dataDir = path.join(tempDir(), 'data');
    const config = loadConfig({ APP_ENV: 'test', DATA_DIR: dataDir });
    const first = bootstrapDataDir(config);
    for (const d of Object.values(dataPaths(dataDir)))
      expect(fs.statSync(d).isDirectory()).toBe(true);
    expect(first.created).toEqual(['session secret', 'VAPID keys', 'document encryption key']);
    expect(first.sessionSecret).toHaveLength(64);
    expect(Buffer.from(first.vapid.publicKey, 'base64url')).toHaveLength(65);
    const second = bootstrapDataDir(config);
    expect(second.created).toEqual([]);
    expect(second.vapid).toEqual(first.vapid);
    expect(second.sessionSecret).toBe(first.sessionSecret);
  });
  it('moves a legacy iadult.db into db/iadult.sqlite without overwriting', () => {
    const dataDir = path.join(tempDir(), 'data');
    fs.mkdirSync(dataDir);
    fs.writeFileSync(path.join(dataDir, 'iadult.db'), 'legacy');
    const config = loadConfig({ APP_ENV: 'test', DATA_DIR: dataDir });
    bootstrapDataDir(config);
    expect(fs.readFileSync(config.dbPath, 'utf8')).toBe('legacy');
    expect(fs.existsSync(path.join(dataDir, 'iadult.db'))).toBe(false);
  });
});
