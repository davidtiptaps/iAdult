# iAdult
Household life-admin PWA (iOS) + Node/Fastify server. TypeScript strict, pnpm monorepo:
apps/server, apps/web, packages/shared. Specs: docs/spec/. Mockups: docs/mockups/.
The user (David) has no terminal and uses the Claude desktop app only.

## Rules for every session and worker
1. Read ONLY the files named in your work order plus the spec section it cites.
2. Use grep and file listings first. Read file ranges, not whole large files.
3. Do exactly the work order. No extra features or refactors. Note ideas in the report.
4. Run only the checks the order names.
5. Never paste large content into reports. Quote at most 10 lines.
6. Commit on the branch named in the order. Do not push or merge unless told.
7. Workers never edit docs/STATE.md, docs/spec/*, or CLAUDE.md.
8. If blocked or unsure, stop and report one question. Do not guess.
9. Report format: STATUS (done/blocked), FILES, CHECKS (pass/fail), NOTES (max 5 lines).

## Commands (Claude runs these, never David)
pnpm check          types, lint, unit, integration, build
pnpm test <path>    one test file
pnpm e2e <name>     Playwright, filtered

## Backup
The laptop folder is the source of truth. GitHub (davidtiptaps/iAdult) is a backup only:
the coordinator pushes main there after finished work. Never pull over local work.

## Pack order
00 Protocol, 01 Master Spec, 02 Testing & Release, 03 Server, 04 Household, 05 Layout & Backend.
After finishing a document, run the Finish Protocol in docs/spec/00 and ask for the next one.

## Versioning
The app version (shown in Settings and in the update banner, e.g. "Update to 2.1.1") lives in apps/web/package.json.
Scheme: MAJOR.MINOR.PATCH. Patch = fixes and small tweaks, minor = new feature, major = big redesign.
Every merge to main that changes the app bumps it first: `pnpm bump patch` (or `minor` / `major`),
then add a line to CHANGELOG.md. The build publishes /version.json so the banner knows what is waiting.
