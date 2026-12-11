# Order 005: Test layers + fixed-clock and seeded-random helpers
Branch: feat/doc02-testing (create from main)      Worker: builder (Sonnet 5.5)

## Goal
Split tests into unit / integration / component layers that `pnpm check` runs, and add deterministic time and random helpers so no test can flake.

## Read only
- CLAUDE.md
- docs/spec/02-testing-release.md sections 3, 4 (item 8 only), 9 ("Quality gate")
- root package.json; packages/shared/package.json; apps/server/package.json; apps/web/package.json
- apps/server/src/app.ts, apps/server/src/config.ts; apps/server/test/ (listing); apps/web/test/ (listing)

## Create or edit
- packages/shared/src/testing/{clock.ts, random.ts, index.ts} + export path `@iadult/shared/testing`
- packages/shared/src/clock.ts (Clock interface: `now(): Date`; `systemClock`)
- apps/server/src/app.ts (accept optional `clock` in buildApp options; use it for timestamps)
- per-package vitest configs so tests live in `test/unit`, `test/integration`, `test/component` (move existing tests, no logic change)
- packages/shared/test/unit/testing.test.ts
- apps/web/test/component/TabBar.test.tsx (also render once in light and once in dark: emulate prefers-color-scheme)

## Requirements
- `fixedClock(iso)` with `advance(ms | {days,hours,minutes})` and `set(iso)`; `seededRandom(seed)` returning a deterministic `next()` and `uuid()` (UUIDv7-shaped).
- Server items route uses injected clock (default systemClock). Integration test asserts createdAt equals the fixed clock.
- Root scripts: `test:unit`, `test:integration`, `test:component`; `check` = typecheck, lint, test:unit, test:integration, test:component, build. Exit non-zero on any failure.
- No test may hit the network.

## Checks (must pass)
- pnpm check

## Out of scope
Playwright, features, seed script, environments.

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines)
