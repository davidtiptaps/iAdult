import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';
import { createDb } from '../../src/db/client.js';
import { runMigrations } from '../../src/db/migrate.js';
import { bootstrapDataDir } from '../../src/bootstrap.js';
import { ensureSetupLink } from '../../src/services/accounts.js';
import { TestClock } from '../helpers.js';

describe('setup link survives server restarts', () => {
  it('reuses an unused link instead of voiding it, and uses localhost for dev', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-link-'));
    try {
      const config = { ...loadConfig({ APP_ENV: 'test', DATA_DIR: dir } as NodeJS.ProcessEnv), appEnv: 'dev' as const };
      bootstrapDataDir(config);
      const { db, sqlite } = createDb(config.dbPath, 'test');
      runMigrations(db);
      const clock = new TestClock();
      const a = ensureSetupLink(db, config, clock)!;
      const b = ensureSetupLink(db, config, clock)!; // a "restart"
      expect(b.url).toBe(a.url);
      expect(a.url.startsWith('http://localhost:5173/setup?token=')).toBe(true);
      clock.advance(25 * 3_600_000);
      expect(ensureSetupLink(db, config, clock)!.url).not.toBe(a.url); // expired: replaced
      sqlite.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
