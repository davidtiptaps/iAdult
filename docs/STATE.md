# iAdult – State

**Current:** document 01 (Master Build Spec), Phase 1 Foundation done, waiting for David's review.
**Branch:** feat/phase1-foundation (pushed to GitHub as backup; merge to main after review).
**Last updated:** 2026-12-11

## Done
- Doc 00: laptop checked, scaffolding, pnpm 12.29, GitHub backup.
- Doc 01 Phase 1 (orders 001-004, all in tasks/done/):
  - pnpm monorepo, strict TS 6.0, ESLint, Prettier; `pnpm check` green (21 tests).
  - packages/shared: Zod schemas for common sync columns, Item, FieldDefinition.
  - apps/server: Fastify on 127.0.0.1:8787, SQLite (better-sqlite3 13 + Drizzle), migrations on start,
    seed script, GET /health, items CRUD (soft delete). Dev data in .data/.
  - apps/web: React 19 + Vite 8 PWA shell, 5-tab bar, Settings shows server status.
  - README.md, ARCHITECTURE.md.

## Phase 1 scope agreed (David: defaults)
- PIN sign-in deferred to doc 04; Tailscale + Windows service docs deferred to doc 03.
- Notifications: tapping opens the item with Done/Snooze (iOS shows no action buttons).

## Next 5 tasks
1. David reviews Phase 1, then merge feat/phase1-foundation into main.
2. Doc 01 header says foundation only: confirm with David whether Phases 2+ wait for later docs.
3. Run Finish Protocol for doc 01, ask for 02 – Testing & Release Plan.

## Open questions
- Final Tailscale machine name before doc 04 (passkeys tie to it).

## Known issues
- updatedAt is an ISO timestamp for now; hybrid logical clock comes with Phase 2 sync.
- Fixed household/user created at server start (TODO doc 04).
- Named agents (builder/tester/reviewer) need a new session to load; workers run as general-purpose on Sonnet.
