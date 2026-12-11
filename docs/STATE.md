# iAdult - State

**Current:** document 02 (Testing & Release) done; waiting for 03 – Server Setup & Hosting. Milestone M1 Foundation done.
**Branch:** main (doc 02 merged). GitHub = backup only.
**Last updated:** 2026-12-11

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

## Next 5 tasks
1. Receive 03 – Server Setup & Hosting, save as docs/spec/03-server-setup.md.
2. Plan doc 03 and ask its questions (include: final Tailscale machine name; service tool choice).
3. Backlog items S1-S7.

## Open questions
- Final Tailscale machine name before doc 04 (passkeys tie to it).

## Known issues
- updatedAt is ISO for now; HLC comes with sync (backlog D2).
- Fixed household/user created at server start (TODO doc 04).
- Visual screenshot tests wait for mockups (doc 05).
- Named agents (builder/tester/reviewer) load only in a new session; workers run as general-purpose on Sonnet.
- Dev servers may be left running on 8787/5173 for the Browser preview.
