# Order 004: README, ARCHITECTURE, full check green
Branch: feat/phase1-foundation      Worker: builder (Sonnet 5.5)

## Goal
Write README.md and ARCHITECTURE.md for the Phase 1 foundation and make `pnpm check` pass from the repo root.

## Read only
- CLAUDE.md
- docs/spec/01-master-build-spec.md sections 3, 4, 8, 12, 13
- docs/DECISIONS.md
- root package.json; apps/server/package.json; apps/web/package.json; packages/shared/package.json (file listings first)

## Create or edit
- README.md (new)
- ARCHITECTURE.md (new)
- root package.json (scripts only, if `check` needs fixing)
- small config fixes in any package only if needed to make `pnpm check` pass (report each)

## Requirements
- README: what iAdult is (2 lines), stack table with exact versions in use and why any differs from spec §3 (TypeScript 6.0 because typescript-eslint; Node 26 per DECISIONS), dev commands (`pnpm install`, `pnpm check`, `pnpm --filter @iadult/server dev`, `pnpm --filter @iadult/web dev`), data folder note (dev uses `.data/`, real data in C:\iAdultData from doc 03). State that Windows service, Tailscale and backup setup come in doc 03, and sign-in in doc 04. Note these are run by Claude, not David.
- ARCHITECTURE: the §4 diagram, the three packages and what each owns, generic items table decision (§8), what exists now vs later phases (short table).
- `pnpm install` must exit 0 without ERR_PNPM_IGNORED_BUILDS: in pnpm-workspace.yaml allow build scripts for exactly esbuild and better-sqlite3 (use the setting pnpm 12 supports; check `pnpm help` / docs). Allow nothing else.
- `pnpm check` runs typecheck, lint, test, build for all workspaces in that order and exits 0.

## Checks (must pass)
- pnpm check

## Out of scope
New features, docs/STATE.md, docs/spec/*, CLAUDE.md, docs/DECISIONS.md.

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines)
