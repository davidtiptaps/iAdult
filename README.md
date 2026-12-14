# iAdult

Household life-admin app: an installable iOS PWA backed by a Node/Fastify server on a Windows 11 PC.
It tracks documents, vehicles, home, bills and reminders offline-first and syncs when the PC is reachable.

## Stack

| Layer | In use | Note |
|---|---|---|
| Runtime | Node 26 | Spec says 22+; Node 26 chosen in docs/DECISIONS.md (no corepack, pnpm installed on its own) |
| Package manager | pnpm 12.29.0 | Workspaces: `apps/server`, `apps/web`, `packages/shared` |
| Language | TypeScript 6.0.3 | Newer than spec; chosen because of typescript-eslint support |
| Shared | Zod 4.6.7 | Schemas and inferred types |
| Server | Fastify 5.12.8, better-sqlite3 13.2.0, Drizzle ORM 0.45.4 | As spec |
| Web | React 19.3.1, Vite 8.4.2, React Router 7.18.7, TanStack Query 5.108.7, Tailwind 4.3.5, vite-plugin-pwa 2.0.0 | As spec |
| Tests | Vitest 5.1.2 | Playwright arrives with the end-to-end work |

## Commands

```
pnpm install                       install and build approved native modules
pnpm check                         typecheck, lint, test, build for every workspace
pnpm --filter @iadult/server dev   start the API with auto-reload
pnpm --filter @iadult/web dev      start the web app on 127.0.0.1:5173
```

These commands are run by Claude, not by David.

## Data folder and hosting

All state lives in one `DATA_DIR` (`db/`, `files/`, `keys/`, `backups/`, `logs/`). Development uses `.data/` inside the repo; production uses `C:\iAdultData` on Windows and `/var/lib/iadult` on Linux. Settings come from `.env` (see `.env.example`).

One server process serves the API (`/api/...`) and the built app. It listens on localhost only and is published to phones with `tailscale serve` (never Funnel).

| Topic | Doc |
|---|---|
| Windows laptop setup, auto-start, sleep/lid hazards | docs/SETUP-WINDOWS.md |
| Tailscale, phones, second household member | docs/TAILSCALE.md |
| Backup, restore, doctor | docs/BACKUP-RESTORE.md |
| Linux server (systemd, Docker, hardening) | docs/SETUP-LINUX.md |
| Moving laptop to Linux | docs/MIGRATE-LAPTOP-TO-LINUX.md |

Check a running server: `scripts\verify.ps1`. Sign-in comes in doc 04.
