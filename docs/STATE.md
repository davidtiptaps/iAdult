# iAdult - State

**Current:** document 04 (Household & Users) done on branch feat/doc04-household-users (not yet merged); waiting for 05 – Layout & Backend Functions.
**Branch:** feat/doc04-household-users (doc 03 merged on main). GitHub = backup only.
**Last updated:** 2026-12-15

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

- Doc 04 (household and users): setup link + Create household, passkeys (WebAuthn) and PIN (Argon2id, lockout), recovery code, `iadult reset-setup | reset-owner`, sessions (30-day sliding trusted / 12 h), devices with new-sign-in notice and revoke, invites (72 h, QR, single use), roles with one `authorize()` function (every table cell tested), item visibility (household / private / shared, private 404s), sensitive flag, assignee / watchers / weekly rotation, notifications with quiet hours and categories, Web Push (stand-in in tests), items/changes endpoint with tombstones, 30-day purge after deleting a user. UI: setup, join, sign-in, recovery, settings (people, invite, profile, devices, app lock), visibility sheet, assignee picker, avatar filter row. 153 tests + e2e (incl. real passkey in Chromium).
  - Existing dev items were kept: the first Owner adopts the old demo household and user.
  - Details and the privacy statement: docs/HOUSEHOLD-AND-PRIVACY.md.

## Next 5 tasks
1. Receive 05 – Layout & Backend Functions (documents, search, sync endpoint: apply the same visibility rules, private files return 404; encrypt sensitive documents at rest; wire the real HLC).
2. Merge feat/doc04-household-users into main after David's check.
3. Later: run `tailscale serve --bg 8787` and the phone check when David is ready; test Docker files on a machine with Docker.
4. Backlog items S1-S7.

## Open questions
- None. Tailscale name decided: `tiptap` (https://tiptap.tail5b0c9d.ts.net); renaming later means re-doing passkeys and Home Screen apps.

## Known issues
- Dockerfile and compose.yaml have never been built (no Docker daemon). Browser preview pane cannot register service workers (real Chromium can).
- Logs rotate per server start (14 daily files kept), not at midnight while running.
- Doctor cannot check database-to-file references until documents exist (doc 05).
- updatedAt is ISO for now; HLC comes with sync (backlog D2).
- Passkey registration needs https or localhost; the preview pane cannot do passkeys (use the dev-only skip button with a PIN). Push to phones untested on real devices (needs tailscale serve).
- Sensitive-document encryption and the 'fresh unlock' gate need documents (doc 05); the unlock window (60 s) and flag exist now.
- Setup/PIN attempt counters live in memory (restart clears them).
- Visual screenshot tests wait for mockups (doc 05).
- Named agents (builder/tester/reviewer) load only in a new session; workers run as general-purpose on Sonnet.
- Dev servers may be left running on 8787/5173 for the Browser preview.
