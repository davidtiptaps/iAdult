import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertDataDirAllowed,
  isProtectedDataDir,
  loadConfig,
  normalizePathForCompare,
} from '../../src/config.js';

describe('loadConfig', () => {
  it('defaults to dev on port 8787 under the repo .data folder', () => {
    const c = loadConfig({});
    expect(c.appEnv).toBe('dev');
    expect(c.port).toBe(8787);
    expect(c.dataDir.replace(/\\/g, '/')).toMatch(/\/\.data$/);
  });

  it('test uses a temp folder', () => {
    const c = loadConfig({ APP_ENV: 'test' });
    expect(c.dataDir.toLowerCase()).toContain('iadult-test');
  });

  it('staging and prod have their own folders and ports', () => {
    const s = loadConfig({ APP_ENV: 'staging' });
    expect(s.dataDir).toBe('C:\\iAdultData-staging');
    expect(s.port).toBe(8788);
    expect(s.dbPath).toBe('C:\\iAdultData-staging\\db\\iadult.sqlite');
    const p = loadConfig({ APP_ENV: 'prod' });
    expect(p.dataDir).toBe('C:\\iAdultData');
    expect(p.port).toBe(8787);
  });

  it('accepts explicit Linux-style paths and ports', () => {
    const c = loadConfig({ APP_ENV: 'prod', DATA_DIR: '/var/lib/iadult', PORT: '9000' });
    expect(c.dataDir).toBe('/var/lib/iadult');
    expect(c.port).toBe(9000);
  });

  it('rejects an unknown APP_ENV and a bad PORT', () => {
    expect(() => loadConfig({ APP_ENV: 'qa' })).toThrow(/Invalid configuration/);
    expect(() => loadConfig({ PORT: '70000' })).toThrow(/Invalid configuration/);
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/Invalid configuration/);
  });
});

describe('prod/staging data guard', () => {
  const protectedPaths = [
    'C:\\iAdultData',
    'c:\\IADULTDATA\\',
    'C:/iAdultData',
    'C:\\iAdultData\\sub\\..',
    'C:\\iAdultData-staging',
    'c:/iadultdata-STAGING/',
    '/mnt/c/iAdultData',
    '/c/iAdultData-staging',
    '/mnt/c/IADULTDATA/backups',
  ];

  for (const dir of protectedPaths) {
    for (const appEnv of ['dev', 'test']) {
      it(`${appEnv} refuses ${dir}`, () => {
        expect(() => loadConfig({ APP_ENV: appEnv, DATA_DIR: dir })).toThrow(/Refusing to start/);
      });
    }
  }

  it('staging and prod may use their folders', () => {
    expect(() => loadConfig({ APP_ENV: 'prod', DATA_DIR: 'C:\\iAdultData' })).not.toThrow();
    expect(() =>
      loadConfig({ APP_ENV: 'staging', DATA_DIR: '/c/iAdultData-staging' }),
    ).not.toThrow();
  });

  it('does not block look-alike folders', () => {
    expect(isProtectedDataDir('C:\\iAdultData2')).toBe(false);
    expect(isProtectedDataDir('C:\\Users\\x\\iAdultData')).toBe(false);
    expect(isProtectedDataDir('/tmp/iadult-test')).toBe(false);
    expect(() => loadConfig({ APP_ENV: 'dev', DATA_DIR: 'C:\\temp\\iadult' })).not.toThrow();
  });

  it('normalizes both path styles', () => {
    expect(normalizePathForCompare('C:\\A\\B\\')).toBe('c:/a/b');
    expect(normalizePathForCompare('/mnt/c/A/./B/../C')).toBe('c:/a/c');
  });
});

describe.runIf(process.platform === 'win32')('guard bypass attempts (Windows spellings)', () => {
  const spellings = [
    'C:iAdultData',
    '\\\\?\\C:\\iAdultData',
    '\\\\?\\c:\\IADULTDATA\\sub',
    '\\\\localhost\\c$\\iAdultData',
    '\\\\127.0.0.1\\C$\\iAdultData\\x',
    '\\\\?\\UNC\\localhost\\c$\\iAdultData-staging',
    'C:\\iAdultData.',
    'C:\\iAdultData\\',
    'C:\\iAdultData...\\',
    'C:\\iAdultData \\',
    'C:/iAdultData/',
  ];
  for (const dir of spellings) {
    it(`dev refuses ${dir}`, () => {
      expect(() => assertDataDirAllowed(dir, 'dev')).toThrow(/Refusing to start/);
    });
  }

  it('relative path that resolves into the protected folder is refused', () => {
    const rel = path.relative(process.cwd(), 'C:\\iAdultData\\x');
    if (!/^[a-zA-Z]:/.test(rel)) expect(isProtectedDataDir(rel)).toBe(true);
  });
});

describe('environment cross-guard', () => {
  it('staging refuses the prod folder and prod refuses the staging folder', () => {
    expect(() => assertDataDirAllowed('C:\\iAdultData', 'staging')).toThrow(/Refusing/);
    expect(() => assertDataDirAllowed('C:\\iAdultData-staging', 'prod')).toThrow(/Refusing/);
    expect(() => loadConfig({ APP_ENV: 'staging', DATA_DIR: 'C:\\iAdultData\\x' })).toThrow(
      /Refusing/,
    );
    expect(() => loadConfig({ APP_ENV: 'prod', DATA_DIR: '/c/iAdultData-staging' })).toThrow(
      /Refusing/,
    );
  });
});

describe('symlink / junction guard', () => {
  it('refuses a link that points into a protected folder', (ctx) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-guard-'));
    try {
      const fakeProd = path.join(tmp, 'fake-prod');
      fs.mkdirSync(fakeProd);
      const link = path.join(tmp, 'link');
      try {
        fs.symlinkSync(fakeProd, link, 'junction');
      } catch {
        ctx.skip();
        return;
      }
      expect(isProtectedDataDir(link, [fakeProd])).toBe(true);
      expect(isProtectedDataDir(path.join(link, 'sub', 'deeper'), [fakeProd])).toBe(true);
      expect(isProtectedDataDir(path.join(tmp, 'other'), [fakeProd])).toBe(false);
      expect(() => assertDataDirAllowed(link, 'dev', [fakeProd])).toThrow(/Refusing/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
});
