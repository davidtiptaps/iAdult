# iAdult - State

**Current:** document 03 (Server Setup & Hosting) done; waiting for 04 – Household & Users. Milestone M1 Foundation done.
**Branch:** main (doc 03 merged). GitHub = backup only.
**Last updated:** 2026-12-14

## Done
- Doc 00: laptop checked, scaffolding, pnpm 12.29, GitHub backup.
- Doc 01 Phase 1: monorepo, shared Zod schemas, Fastify + SQLite + Drizzle migrations, /health,
  items CRUD, empty PWA shell with 5 tabs, README, ARCHITECTURE. Phases 2+ wait for later docs.
- Doc 02 (orders 005-008):
  - Test layers: `pnpm check` = shared build, typecheck, lint, unit, integration, component, build (70 tests).
  - Fixed clock + seeded random helpers (`@iadult/shared/testing`); server takes an injected clock.
  - `pnpm e2e [name]`: Playwright WebKit + Chromium at 390x844, axe check, temp data per run (ports 8799/4179).
  - APP_ENV dev/test/staging/prod with a hardened real-data guard (resolve + realpath, UNC, junctions).
  - Deterministic seed (refuses prod/staging). `pnpm release -Version x.y.z [-WhatIf]`: steps 1-2 real, 3-7 stubs for doc 03.
  - CHANGELOG.md, BUGS.md, v0.1 backlog in tasks/backlog.md.

- Doc 03 (order 009): one process serves PWA + API (`/api`), DATA_DIR layout (db, files, keys, backups, logs), .env loading, secrets + VAPID keys generated once, daily log files, richer /health, security headers, loopback-only bind, PUBLIC_URL host warning, API version check (426).
  - Backups: nightly (after 03:00, catches up after sleep), checksum manifest, mirror dir, prune; `iadult backup | restore | doctor` (`pnpm --filter @iadult/server cli ...`, `scripts\windows\iadult.cmd`); pre-migration copy; tested round trip. 87 tests + e2e pass.
  - Scripts/docs: scripts/verify.ps1, scripts/windows/install-autostart.ps1 (NOT installed, David wants manual start), scripts/update.ps1, deploy/linux (systemd, update), Dockerfile + compose.yaml (UNTESTED, no Docker daemon), docs/SETUP-WINDOWS, SETUP-LINUX, MIGRATE-LAPTOP-TO-LINUX, BACKUP-RESTORE, TAILSCALE.
  - Not done on purpose: `tailscale serve` not run, power plan unchanged (David said development mode only).

## Next 5 tasks
1. Receive 04 – Household & Users (passkeys tie to the Tailscale name `tiptap`; one-time setup link goes in the server console).
2. Replace the fixed household/user in config with real ones.
3. Later: run `tailscale serve --bg 8787` and the phone check when David is ready; test Docker files on a machine with Docker.
4. Backlog items S1-S7.

## Open questions
- None. Tailscale name decided: `tiptap` (https://tiptap.tail5b0c9d.ts.net); renaming later means re-doing passkeys and Home Screen apps.

## Known issues
- Dockerfile and compose.yaml have never been built (no Docker daemon). Browser preview pane cannot register service workers (real Chromium can).
- Logs rotate per server start (14 daily files kept), not at midnight while running.
- Doctor cannot check database-to-file references until documents exist (doc 05).
- updatedAt is ISO for now; HLC comes with sync (backlog D2).
- Fixed household/user created at server start (TODO doc 04).
- Visual screenshot tests wait for mockups (doc 05).
- Named agents (builder/tester/reviewer) load only in a new session; workers run as general-purpose on Sonnet.
- Dev servers may be left running on 8787/5173 for the Browser preview.
