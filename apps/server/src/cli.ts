import path from 'node:path';
import { fileURLToPath } from 'node:url';
import BetterSqlite3 from 'better-sqlite3';
import { createBackup, doctor, preMigrationBackup, restoreBackup } from './backup.js';
import { bootstrapDataDir } from './bootstrap.js';
import { loadConfig } from './config.js';
import { loadDotenvFile } from './dotenv.js';

const USAGE = `iAdult command line

  backup                    Snapshot the database, files and keys into DATA_DIR/backups/<date>
  restore <folder> [--replace]
                            Restore a backup folder (server must be stopped).
                            --replace moves existing data to restore-previous-<time> first.
  doctor                    Check the data folder, schema, files and latest backup (exit 1 on problems)

Uses the same settings as the server (APP_ENV, DATA_DIR, .env).`;

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  loadDotenvFile(path.join(repoRoot, '.env'));
  const config0 = loadConfig();
  loadDotenvFile(path.join(config0.dataDir, '.env'));
  const config = loadConfig();

  switch (cmd) {
    case 'backup': {
      bootstrapDataDir(config);
      const sqlite = new BetterSqlite3(config.dbPath, { fileMustExist: true });
      try {
        const r = await createBackup(sqlite, config);
        console.log(
          `Backup done: ${r.folder} (${Math.round(r.bytes / 1024)} KB)${r.mirrored ? ', mirrored' : ''}`,
        );
      } finally {
        sqlite.close();
      }
      return 0;
    }
    case 'restore': {
      const folder = rest.find((a) => !a.startsWith('--'));
      if (!folder) {
        console.error('Usage: restore <backup folder> [--replace]');
        return 2;
      }
      const r = await restoreBackup(path.resolve(folder), config, {
        replace: rest.includes('--replace'),
      });
      console.log(`Restored ${r.restoredFrom} into ${config.dataDir}`);
      if (r.setAside) console.log(`Previous data moved to ${r.setAside}`);
      console.log('Next: start the server, then run "doctor".');
      return 0;
    }
    case 'doctor': {
      const r = doctor(config);
      for (const n of r.notes) console.log(`  ok   ${n}`);
      for (const p of r.problems) console.log(`  FAIL ${p}`);
      console.log(
        r.problems.length ? `${r.problems.length} problem(s) found.` : 'Doctor found no problems.',
      );
      return r.problems.length ? 1 : 0;
    }
    case 'pre-migrate': {
      const dir = preMigrationBackup(config);
      console.log(dir ? `Pre-migration copy: ${dir}` : 'No migrations pending.');
      return 0;
    }
    default:
      console.log(USAGE);
      return cmd ? 2 : 0;
  }
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(`iAdult: ${(err as Error).message}`);
    process.exit(1);
  },
);
