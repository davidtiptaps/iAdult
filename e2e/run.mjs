// Runs Playwright; an optional first argument becomes a --grep name filter.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const name = process.argv.slice(2).join(' ').trim();
const args = ['exec', 'playwright', 'test', ...(name ? ['--grep', JSON.stringify(name)] : [])];
const res = spawnSync('pnpm', args, { cwd: here, stdio: 'inherit', shell: true });
process.exit(res.status ?? 1);
