import { execSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview, type PreviewServer } from 'vite';

export const SERVER_PORT = 8799;
export const WEB_PORT = 4179;
export const BASE_URL = `http://127.0.0.1:${WEB_PORT}`;
/** Always a throwaway folder under the OS temp dir; never C:\iAdultData or .data/. */
export const DATA_DIR = path.join(os.tmpdir(), 'iadult-e2e-data');

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

async function waitForHealth(url: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${url}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

let serverProc: ChildProcess | undefined;
let previewServer: PreviewServer | undefined;

export async function startStack(): Promise<void> {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  execSync('pnpm --filter @iadult/shared build && pnpm --filter @iadult/server build && pnpm --filter @iadult/web build', {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  serverProc = spawn(process.execPath, ['apps/server/dist/server.js'], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(SERVER_PORT), DATA_DIR },
    stdio: 'inherit',
  });
  previewServer = await preview({
    root: path.join(repoRoot, 'apps', 'web'),
    configFile: path.join(repoRoot, 'apps', 'web', 'vite.config.ts'),
    preview: {
      host: '127.0.0.1',
      port: WEB_PORT,
      strictPort: true,
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${SERVER_PORT}`,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, ''),
        },
      },
    },
  });
  await waitForHealth(`http://127.0.0.1:${SERVER_PORT}/health`);
  await waitForHealth(BASE_URL);
}

export async function stopStack(): Promise<void> {
  await previewServer?.close();
  serverProc?.kill();
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}
