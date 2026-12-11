import fs from 'node:fs';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
fs.mkdirSync(config.dataDir, { recursive: true });
const app = buildApp({ dbPath: config.dbPath, config });

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
