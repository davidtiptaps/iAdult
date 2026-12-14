import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Server version from the repo root package.json (bumped by `pnpm release`). */
export function readVersion(): string {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(here, '..', '..', '..', 'package.json'), 'utf8'),
    ) as { version?: string };
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export { API_VERSION } from '@iadult/shared';
