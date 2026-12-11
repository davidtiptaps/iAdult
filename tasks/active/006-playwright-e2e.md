# Order 006: Playwright e2e + axe setup
Branch: feat/doc02-testing      Worker: builder (Sonnet 5.5)

## Goal
`pnpm e2e` (and `pnpm e2e <name>`) runs Playwright against a real server + built web app with a temp data folder, on WebKit and Chromium at 390x844, including an axe accessibility check.

## Read only
- CLAUDE.md
- docs/spec/02-testing-release.md sections 3, 6 (naming rule only), 8 ("test" row)
- root package.json; apps/server/package.json; apps/web/package.json; apps/web/vite.config.ts
- apps/server/src/config.ts, apps/server/src/server.ts

## Create or edit
- e2e/{playwright.config.ts, package.json, tsconfig.json} (new workspace `@iadult/e2e`; add to pnpm-workspace if needed)
- e2e/support/{server.ts (start/stop server on a free port with a fresh temp DATA_DIR), axe.ts}
- e2e/tests/app-shell.spec.ts
- root package.json: `e2e` script (passes a name filter through to `--grep`), `e2e:install` script
- .gitignore (playwright-report, test-results)

## Requirements
- Install @playwright/test and @axe-core/playwright (approved). Download only the chromium and webkit browsers (approved, ~300 MB).
- Projects: "webkit-iphone" and "chromium-mobile", viewport 390x844, isMobile where supported. `--trace off` by default; retain trace on failure only.
- webServer (or global setup): build web, start server and `vite preview` (proxy /api) on fixed test ports, temp DATA_DIR deleted after the run. Never touch C:\iAdultData or .data/.
- Test named after the user story: "user opens the app and sees the five tabs and a healthy server": visits /settings, sees "Server: OK", clicks each tab, then runs axe on the page with no serious/critical violations.
- No test depends on the internet.

## Checks (must pass)
- pnpm e2e
- pnpm e2e "five tabs"
- pnpm check (still green)

## Out of scope
Visual screenshot baselines (need mockups from doc 05), feature flows.

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines)
