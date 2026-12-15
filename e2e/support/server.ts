import { execSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview, type PreviewServer } from 'vite';

export const SERVER_PORT = 8799;
export const WEB_PORT = 4179;
export const BASE_URL = `http://127.0.0.1:${WEB_PORT}`;
/** Per-run throwaway folder under the OS temp dir (created in startStack); never C:\iAdultData or .data/. */
export let DATA_DIR = '';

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

function removeDataDir(): void {
  if (DATA_DIR)
    fs.rmSync(DATA_DIR, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

async function waitForExit(proc: ChildProcess, timeoutMs = 10_000): Promise<void> {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      resolve();
    }, timeoutMs);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    proc.kill();
  });
}

export async function startStack(): Promise<void> {
  DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-e2e-'));
  try {
    execSync(
      'pnpm --filter @iadult/shared build && pnpm --filter @iadult/server build && pnpm --filter @iadult/web build',
      {
        cwd: repoRoot,
        stdio: 'inherit',
      },
    );
    const proc = spawn(process.execPath, ['apps/server/dist/server.js'], {
      cwd: repoRoot,
      env: { ...process.env, APP_ENV: 'test', PORT: String(SERVER_PORT), DATA_DIR },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    serverProc = proc;
    // The server prints the one-time setup link when nobody has set up the household yet.
    let out = '';
    proc.stdout?.on('data', (chunk: Buffer) => {
      process.stdout.write(chunk);
      out += chunk.toString();
      const m = /(http:\/\/localhost:\d+\/setup\?token=\S+)/.exec(out);
      if (m && !process.env.E2E_SETUP_URL) {
        process.env.E2E_SETUP_URL = m[1]!.replace(/^http:\/\/localhost:\d+/, BASE_URL);
      }
    });
    const exited = new Promise<never>((_, reject) => {
      proc.once('exit', (code) => reject(new Error(`e2e server exited early (code ${code})`)));
    });
    exited.catch(() => undefined);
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
          },
        },
      },
    });
    await Promise.race([
      (async () => {
        await waitForHealth(`http://127.0.0.1:${SERVER_PORT}/health`);
        await waitForHealth(BASE_URL);
      })(),
      exited,
    ]);
  } catch (err) {
    await stopStack();
    throw err;
  }
}

export async function stopStack(): Promise<void> {
  const proc = serverProc;
  const web = previewServer;
  serverProc = undefined;
  previewServer = undefined;
  try {
    await web?.close();
  } catch {
    // keep going: the data folder must still be cleaned up
  }
  if (proc) await waitForExit(proc);
  removeDataDir();
}
