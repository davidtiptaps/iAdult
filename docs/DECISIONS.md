# Decisions

Newest at the bottom. One entry per decision: date, decision, why, who.

- 2026-12-11 · Project folder is C:\Users\david\webapps\iAdult2 (not Documents\iadult). Why: David already set it up there. Who: David.
- 2026-12-11 · Code backed up to GitHub repo davidtiptaps/iAdult; the laptop stays the source of truth. Who: David.
- 2026-12-11 · Coordinator pauses for a progress check every 3 to 4 tasks. Who: David (default).
- 2026-12-11 · Progress is shown in the Browser preview pane of the Code tab. Who: David (default).
- 2026-12-11 · Node.js 26 is used (meets the 22+ rule). Node 26 has no corepack, so pnpm is installed on its own. Who: Claude.
- 2026-12-11 · Reminders stay as specced (server push + Today screen). No calendar export or always-awake setup for now; reminders pause while the laptop is off or asleep. Who: David.
- 2026-12-11 · Phase 1 approved. Doc 01 Phases 2+ wait; next is doc 02. Who: David.
- 2026-12-11 · Doc 02: Playwright browsers (WebKit, Chromium) + axe approved; staging = C:\iAdultData-staging on port 8788; release script in PowerShell now, Linux later; feature branches merged on the laptop after checks, GitHub is backup only (no pull requests); v0.1 'second device' = a browser on the laptop for now. Who: David.
- 2026-12-13 · Doc 03: keep better-sqlite3 (has the online backup call and prebuilt Windows binaries); Tailscale machine name stays `tiptap` (URL https://tiptap.tail5b0c9d.ts.net; renaming later means new passkeys and Home Screen apps); no auto-start for now (script written, not installed); no power-plan change; libraries approved: croner, @fastify/static, @fastify/helmet (Fastify's built-in pino is used, no separate pino). Who: David.
- 2026-12-13 · Doc 03: API moved under /api (the app has an /items page); /health stays at the root too. Database path is now DATA_DIR/db/iadult.sqlite (old iadult.db is moved automatically). Windows prod folder stays C:\iAdultData (not the spec's %USERPROFILE%\iAdultData); Linux prod default is /var/lib/iadult. Who: Claude.
- 2026-12-13 · Doc 03: BIND_ADDRESS accepts loopback only. Backups include keys/ (needed to restore on Linux), so mirrors must be private. Restore never deletes: existing data is moved to restore-previous-<time>/. Who: Claude.
- 2026-12-13 · Doc 03: start window falls back to running tsx/vite through node when pnpm is not installed for David's Windows account (the Claude app sees a private copy of %APPDATA%, so its pnpm is not David's). Who: Claude.
- 2026-12-15 · Doc 04: libraries approved by David (defaults): @simplewebauthn/server + browser, @node-rs/argon2 (prebuilt, no compiler), qrcode, web-push. Existing dev items are kept: the first Owner adopts the old demo household and user. Only the Owner invites, removes and changes roles. Sensitive documents are hidden from non-Owners unless the Owner grants it per person. Real Web Push is built now but tested with a stand-in until tailscale serve is on. PIN optional at setup; a development-only "skip passkey" exists in dev and test (never in prod). Who: David.
- 2026-12-15 · Doc 04: the item's existing `userId` is the owner (`ownerId` in the API). Owner export covers what the Owner can see (not others' Private items); Adult exports household items only. Recovery code format: 24 characters in six groups, shown once. Sign-in screen lists people's names and colors to anyone who can reach the server (tailnet only). Private items of a deleted user are removed after 30 days, with an Owner warning 7 days before. Who: Claude.
