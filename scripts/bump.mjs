// Bumps the app version shown in Settings: node scripts/bump.mjs patch|minor|major
import fs from 'node:fs';
const file = new URL('../apps/web/package.json', import.meta.url);
const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
const kind = process.argv[2];
let [maj, min, pat] = pkg.version.split('.').map(Number);
if (kind === 'major') { maj++; min = 0; pat = 0; }
else if (kind === 'minor') { min++; pat = 0; }
else if (kind === 'patch') { pat++; }
else { console.error('Usage: pnpm bump patch|minor|major'); process.exit(1); }
pkg.version = `${maj}.${min}.${pat}`;
fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
console.log('Version is now ' + pkg.version);
