# Order 002: Fastify server, SQLite + migrations, health, items CRUD
Branch: feat/phase1-foundation      Worker: builder (Sonnet 5.5)

## Goal
A Fastify server in `apps/server` with SQLite (better-sqlite3 + Drizzle), migrations, `GET /health`, and generic items CRUD using the shared Zod schemas.

## Read only
- CLAUDE.md
- packages/shared/src (listing first; read schemas/item.ts and common.ts)
- docs/spec/01-master-build-spec.md sections 4 ("Sync design" first bullet only), 7, 8, 9 (`/items`, `/health`), 11
- root package.json, tsconfig.base.json, eslint.config.js

## Create or edit
- apps/server/{package.json, tsconfig.json, drizzle.config.ts}
- apps/server/src/{config.ts, app.ts, server.ts}
- apps/server/src/db/{schema.ts, client.ts, migrate.ts, seed.ts}
- apps/server/src/routes/{health.ts, items.ts}
- apps/server/drizzle/ (generated migration)
- apps/server/test/{health.test.ts, items.test.ts}

## Requirements
- `buildApp({ dbPath })` factory in app.ts for tests; server.ts reads config (DATA_DIR, PORT, default 8787) and binds to 127.0.0.1 only.
- Dev default DATA_DIR = `<repo>/.data` (gitignored). Never touch C:\iAdultData.
- Tables now: households, users, items (spec §8 generic table: id, householdId, type, title, notes, tags JSON, status, data JSON, custom JSON, pinned, createdAt, updatedAt, deletedAt, archivedAt, version, deviceId). Other §8 tables come later.
- Migrations run on start. Seed script creates one demo household + user + 2 items.
- Items: GET list (filter type, tag, status; excludes deleted), GET by id, POST, PATCH, DELETE = soft delete. Validate with shared Zod; 400 on bad input; 404 when missing. UUIDv7 ids. No auth yet (single fixed household from config; mark TODO for doc 04).
- Never log request bodies.
- Scripts: dev, build, start, test, typecheck, lint, db:generate, db:migrate, db:seed.
- Tests use a temp DB file (or :memory:) and Fastify inject.

## Checks (must pass)
- pnpm --filter @iadult/server test, typecheck, lint, build

## Out of scope
Auth, sync endpoints, files, reminders, push, Tailscale, Windows service, web app.
If better-sqlite3 fails to install or build, STOP and report (do not install build tools).

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines)
