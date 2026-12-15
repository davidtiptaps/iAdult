// Makes every app icon from docs/assets/icon.svg (doc 05, section 11). Run by Claude: node scripts/make-icons.mjs
// Uses the Chromium that Playwright already installed for the e2e tests, so no extra tools are needed.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'e2e', 'package.json'));
const { chromium } = require('@playwright/test');

const svg = fs.readFileSync(path.join(root, 'docs/assets/icon.svg'), 'utf8');
const out = path.join(root, 'apps/web/public');
fs.mkdirSync(out, { recursive: true });

// Full-bleed squares: iOS rounds the corners itself, so there must be no transparent or pre-rounded corners.
// The maskable icon shrinks the house into the central safe zone (80 percent) and keeps the background to every edge.
const maskable = svg.replace('<g fill="none"', '<g transform="translate(512 512) scale(0.78) translate(-512 -512)" fill="none"');
const jobs = [
  ['apple-touch-icon.png', 180, svg],
  ['apple-touch-icon-167.png', 167, svg],
  ['apple-touch-icon-152.png', 152, svg],
  ['icon-192.png', 192, svg],
  ['icon-512.png', 512, svg],
  ['icon-maskable-512.png', 512, maskable],
  ['favicon-32.png', 32, svg],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, source] of jobs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:#000}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  await page.screenshot({ path: path.join(out, name), clip: { x: 0, y: 0, width: size, height: size }, omitBackground: false });
  console.log('wrote', name);
}
await browser.close();
fs.copyFileSync(path.join(root, 'docs/assets/icon.svg'), path.join(out, 'favicon.svg'));
console.log('wrote favicon.svg');
