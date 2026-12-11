// Runs Playwright; an optional first argument becomes a --grep name filter (no shell involved).
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const name = process.argv.slice(2).join(' ').trim();
const require = createRequire(path.join(here, 'package.json'));
const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
const args = [cli, 'test', ...(name ? ['--grep', name] : [])];
const res = spawnSync(process.execPath, args, { cwd: here, stdio: 'inherit' });
process.exit(res.status ?? 1);
