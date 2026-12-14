# Backup and restore

Everything iAdult needs to restore itself is in one folder, `DATA_DIR`:

| Folder | Holds |
|---|---|
| `db/` | the SQLite database |
| `files/` | uploaded documents (named by their SHA-256) |
| `keys/` | session secret and VAPID keys |
| `backups/` | dated snapshots |
| `logs/` | daily log files (last 14 kept) |

Settings live in `.env` (next to the repo, or inside `DATA_DIR`). `.env` is **not** in the backup: keep a copy (see the Linux migration doc).

## Automatic backups

The server wakes once a minute. After 03:00 local time, if today has no backup, it takes one. If the laptop was asleep at 03:00 it catches up when it wakes. Each backup is `backups/YYYY-MM-DD/` with:

- `db/iadult.sqlite`: a consistent copy made with SQLite's online backup (safe while the app is running)
- `files/` and `keys/`
- `manifest.json`: size and SHA-256 of every file

Backups older than `BACKUP_KEEP_DAYS` (default 30) are removed. Set `BACKUP_MIRROR_DIR` (an external drive or NAS share) to get a second copy after every run. **Backups contain your keys**, so keep the mirror somewhere only you can read.

Before the server applies a new database migration it copies the database to `backups/pre-migration-<time>/`.

`/health` shows `lastBackupAt` and warns when the last success is over 36 hours old. `scripts\verify.ps1` shows the same.

## Commands

Windows: `scripts\windows\iadult.cmd <command>` (after `pnpm build`). Developers: `pnpm --filter @iadult/server cli <command>`. Linux: `iadult <command>`.

| Command | What it does |
|---|---|
| `backup` | take a backup now (the server may be running) |
| `restore <folder> [--replace]` | restore a backup folder. Refuses while the server is running, and refuses if the checksums do not match. Without `--replace` it refuses when a database already exists; with it, the old `db/`, `files/` and `keys/` are moved to `restore-previous-<time>/` (never deleted). |
| `doctor` | read-only check: folders, keys, database integrity, schema version, file names vs checksums, latest backup. Exit code 1 if anything is wrong. |

## Restore walk-through

1. Stop the server (close its window, or stop the task).
2. `iadult restore C:\iAdultData\backups\2026-12-14 --replace`
3. Start the server, then `iadult doctor`. It should report no problems.

## Test it once

Restoring is only trustworthy if you have tried it. Restore a backup into a scratch folder:

```powershell
$env:APP_ENV='dev'; $env:DATA_DIR="$env:TEMP\iadult-restore-test"
scripts\windows\iadult.cmd restore C:\iAdultData\backups\<date>
scripts\windows\iadult.cmd doctor
```

The automated tests do the same round trip (backup, tamper detection, restore, doctor) on every `pnpm check`.
