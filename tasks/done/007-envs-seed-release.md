# Order 007: Environments, seed script, release script skeleton, changelog
Branch: feat/doc02-testing      Worker: builder (Sonnet 5.5)

## Goal
Four named environments with guarded config, a deterministic seed script, and a PowerShell release script skeleton that runs the quality gates.

## Read only
- CLAUDE.md
- docs/spec/02-testing-release.md sections 4 (item 8), 8, 9, 12 (first bullet)
- apps/server/src/config.ts; apps/server/src/db/seed.ts; apps/server/package.json; root package.json; .env.example
- packages/shared/src/testing/index.ts

## Create or edit
- apps/server/src/config.ts (+ apps/server/test/unit/config.test.ts)
- apps/server/src/db/seed.ts
- .env.example
- scripts/release.ps1 (new)
- CHANGELOG.md (new, "Unreleased" section), BUGS.md (new, template + P0-P3 legend)

## Requirements
- `APP_ENV` = dev | test | staging | prod, validated with Zod. Defaults: dev → DATA_DIR `<repo>/.data`, PORT 8787; test → temp folder; staging → `C:\iAdultData-staging`, PORT 8788; prod → `C:\iAdultData`, PORT 8787 (Linux-style paths also accepted when set explicitly).
- Guard: dev/test refuse to start if DATA_DIR resolves to the prod or staging folder (case-insensitive, Windows and Linux path styles). Unit tests cover both path styles and the guard.
- Seed: uses seededRandom + fixed clock; idempotent; refuses to run when APP_ENV is prod; creates 1 household, 2 users, ~10 items (some with tags and due dates).
- release.ps1: params `-Version`; steps 1–2 real (check clean tree on main, run `pnpm check` and `pnpm e2e`, update CHANGELOG heading and package versions, create tag only if both pass); steps 3–7 as clearly marked TODO stubs that print "comes in doc 03". Supports `-WhatIf` dry run. Never pushes.

## Checks (must pass)
- pnpm check
- powershell -File scripts/release.ps1 -Version 0.0.1 -WhatIf (exits 0, changes nothing)

## Out of scope
Backup, staging deploy, rollback, Windows service, Tailscale.

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines)
