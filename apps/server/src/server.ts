import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { bootstrapDataDir } from './bootstrap.js';
import { dataPaths, loadConfig } from './config.js';
import { preMigrationBackup } from './backup.js';
import type { AuthService } from './auth/service.js';
import { ensureSetupLink } from './services/accounts.js';
import { loadDotenvFile } from './dotenv.js';
import { createLogStream } from './logging.js';

// .env lives next to the repo (never committed). Real environment variables win over it.
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
loadDotenvFile(path.join(repoRoot, '.env'));

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(`iAdult cannot start: ${(err as Error).message}`);
  process.exit(1);
}
loadDotenvFile(path.join(config.dataDir, '.env'));
config = loadConfig();

const secrets = bootstrapDataDir(config);
const preCopy = preMigrationBackup(config);
if (preCopy) console.log(`Database copied before migrating: ${preCopy}`);
const logStream = createLogStream(dataPaths(config.dataDir).logs, true);
let svc: AuthService | undefined;
const app = buildApp({
  onReady: (s) => {
    svc = s;
  },
  scheduler: true,
  dbPath: config.dbPath,
  config: { ...config, sessionSecret: secrets.sessionSecret, vapid: secrets.vapid, filesKey: secrets.filesKey },
  logStream,
});
if (secrets.created.length) app.log.info(`Created on first run: ${secrets.created.join(', ')}`);
if (config.host !== '127.0.0.1' && config.host !== '::1' && config.host !== 'localhost') {
  app.log.warn('Server is not bound to loopback');
}

const stop = (signal: string) => {
  app.log.info(`${signal} received, shutting down`);
  void app.close().then(() => process.exit(0));
};
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));

try {
  await app.listen({ host: config.host, port: config.port });
  const link = svc ? ensureSetupLink(svc.db, config, svc.clock) : null;
  if (link) {
    console.log('');
    console.log('  No one has set up this household yet. Open this link (valid 24 hours, works once):');
    console.log(`  ${link.url}`);
    console.log('');
  }
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
