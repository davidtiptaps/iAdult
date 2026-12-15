// Keeps apps/web/dist current for the phone. Replaces `vite build --watch`, which
// fails with the PWA plugin on the 2nd build and leaves dist empty (404 on the phone).
// Builds to dist-next, then mirrors into dist only if the build succeeded.
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync, existsSync, rmSync, cpSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web');
const vite = path.join(web, 'node_modules', 'vite', 'bin', 'vite.js');
const dist = path.join(web, 'dist');
const next = path.join(web, 'dist-next');

function newest(dir) {
  let t = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newest(p) : statSync(p).mtimeMs);
  }
  return t;
}
function stamp() {
  let t = 0;
  for (const d of ['src', 'public', '../../packages/shared/src']) t = Math.max(t, newest(path.join(web, d)));
  for (const f of ['index.html', 'vite.config.ts', 'package.json']) t = Math.max(t, statSync(path.join(web, f)).mtimeMs);
  return t;
}
function build() {
  console.log(new Date().toLocaleTimeString(), 'building web...');
  const r = spawnSync(process.execPath, [vite, 'build', '--outDir', next, '--emptyOutDir', '--bypass-lock'], { cwd: web, stdio: 'inherit' });
  if (r.status === 0 && existsSync(path.join(next, 'index.html'))) {
    rmSync(dist, { recursive: true, force: true });
    cpSync(next, dist, { recursive: true });
    console.log(new Date().toLocaleTimeString(), 'web build live');
  } else console.log('web build FAILED, keeping the previous version');
  rmSync(next, { recursive: true, force: true });
}

let built = 0;
if (!existsSync(path.join(dist, 'index.html')) || stamp() > statSync(path.join(dist, 'index.html')).mtimeMs) { built = stamp(); build(); }
else built = stamp();
setInterval(() => { try { const s = stamp(); if (s > built) { built = s; setTimeout(build, 1500); } } catch (e) { console.log(String(e)); } }, 5000);
