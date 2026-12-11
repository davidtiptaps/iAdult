import { describe, expect, it } from 'vitest';
import { isProtectedDataDir, loadConfig, normalizePathForCompare } from '../../src/config.js';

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
    expect(s.dbPath).toBe('C:\\iAdultData-staging\\iadult.db');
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
    expect(() => loadConfig({ APP_ENV: 'staging', DATA_DIR: '/c/iAdultData-staging' })).not.toThrow();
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
