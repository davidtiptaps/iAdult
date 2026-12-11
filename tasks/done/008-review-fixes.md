# Order 008: Fix doc 02 review findings (data-folder guard, e2e cleanup, release script)
Branch: feat/doc02-testing      Worker: builder (Sonnet 5.5)

## Goal
Make the "never touch real data" guard impossible to bypass, and make e2e and the release script robust.

## Read only
- CLAUDE.md
- apps/server/src/config.ts, apps/server/src/app.ts, apps/server/src/db/{client,seed}.ts
- e2e/support/{server.ts, global-setup.ts}, e2e/run.mjs
- scripts/release.ps1

## Create or edit
- apps/server/src/config.ts (+ apps/server/test/unit/config.test.ts)
- apps/server/src/app.ts and/or apps/server/src/db/client.ts
- apps/server/src/db/seed.ts
- e2e/support/{server.ts, global-setup.ts}, e2e/run.mjs
- scripts/release.ps1

## Requirements
1. Guard: resolve DATA_DIR to an absolute path first (path.resolve; win32 rules on Windows), strip `\\?\` prefix, then realpath (`fs.realpathSync.native`) of the nearest existing ancestor; compare case-insensitively against realpath'd prod and staging folders. Reject UNC admin-share forms (`\\localhost\c$\...`, `\\127.0.0.1\c$\...`) pointing at them. Unit tests for relative path, `C:iAdultData`, `\\?\C:\iAdultData`, UNC, trailing dot/slash, and a symlink/junction in a temp folder (skip that one gracefully if creating links isn't permitted).
2. Run the same guard inside buildApp/createDb on the final DB path's directory using the active APP_ENV, so `dbPath` overrides cannot bypass it. Tests may pass temp paths only.
3. staging refuses the prod folder; prod refuses the staging folder.
4. Seed refuses prod and staging.
5. e2e: spawned server gets APP_ENV=test explicitly; if startup fails, stop everything that started; await process exit before deleting the temp dir; rmSync with retries; per-run unique temp DATA_DIR (mkdtemp).
6. e2e/run.mjs: spawn without shell (pass args array; resolve the playwright bin), so any test name works.
7. release.ps1: explicit UTF-8 (no BOM) read/write; check `$LASTEXITCODE` after every native command and stop on failure; refuse if the tag already exists or the version is not higher than the current one.

## Checks (must pass)
- pnpm check
- pnpm e2e
- pnpm release -Version 0.0.1 -WhatIf

## Out of scope
Anything else. Never create or touch C:\iAdultData or C:\iAdultData-staging.

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines)
