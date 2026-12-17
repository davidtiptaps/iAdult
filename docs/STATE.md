# iAdult - State

**Current:** doc 05 is merged into main and confirmed on David's iPhone (v0.1 acceptance passed 2026-12-15). Features since built: daily digest, vehicles, chores, custom fields, Add sheet, Search, Settings extras, update button. David is polishing before more builds; new work is driven from the project chat, one thread per task.
**Branch:** main (all feature branches merged). GitHub = backup only.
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
  - CHANGELOG.md, BUGS.md, v0.1 backlog archived in docs/archive/v0.1-backlog.md.

- Doc 03 (order 009): one process serves PWA + API (`/api`), DATA_DIR layout (db, files, keys, backups, logs), .env loading, secrets + VAPID keys generated once, daily log files, richer /health, security headers, loopback-only bind, PUBLIC_URL host warning, API version check (426).
  - Backups: nightly (after 03:00, catches up after sleep), checksum manifest, mirror dir, prune; `iadult backup | restore | doctor` (`pnpm --filter @iadult/server cli ...`, `scripts\windows\iadult.cmd`); pre-migration copy; tested round trip. 87 tests + e2e pass.
  - Scripts/docs: scripts/verify.ps1, scripts/windows/install-autostart.ps1 (NOT installed, David wants manual start), scripts/update.ps1, deploy/linux (systemd, update), Dockerfile + compose.yaml (UNTESTED, no Docker daemon), docs/SETUP-WINDOWS, SETUP-LINUX, MIGRATE-LAPTOP-TO-LINUX, BACKUP-RESTORE, TAILSCALE.
  - Not done on purpose: `tailscale serve` not run, power plan unchanged (David said development mode only).

- Doc 04 (household and users): setup link + Create household, passkeys (WebAuthn) and PIN (Argon2id, lockout), recovery code, `iadult reset-setup | reset-owner`, sessions (30-day sliding trusted / 12 h), devices with new-sign-in notice and revoke, invites (72 h, QR, single use), roles with one `authorize()` function (every table cell tested), item visibility (household / private / shared, private 404s), sensitive flag, assignee / watchers / weekly rotation, notifications with quiet hours and categories, Web Push (stand-in in tests), items/changes endpoint with tombstones, 30-day purge after deleting a user. UI: setup, join, sign-in, recovery, settings (people, invite, profile, devices, app lock), visibility sheet, assignee picker, avatar filter row. 153 tests + e2e (incl. real passkey in Chromium).
  - Existing dev items were kept: the first Owner adopts the old demo household and user.
  - Details and the privacy statement: docs/HOUSEHOLD-AND-PRIVACY.md.

- Doc 05 (v0.1 slice): design tokens + light/dark theme + 21 components (/dev/gallery in dev); floating bottom bar shell; Dexie local store + sync client; POST /sync/push, GET /sync/pull (field-level last-write-wins, real HLC, idempotent, same visibility rules); items list/detail/add on the local store; reminder rules in shared (`reminders.ts`), due-today notices each minute, overdue respects switch-off and snooze; Today dashboard from real data; documents vault (upload, encryption of sensitive files with keys/files.key, Needs attention, renewal, expiry notices at 90/30 days, unlock sheet); custom service worker (push + offline shell); icon + manifest (`node scripts/make-icons.mjs`). Server 74 integration + 71 unit, shared 40, web 16, e2e 9.
  - Not built yet (doc 05 later steps): custom fields (4.5), vehicle detail (4.2), chores (4.4), Add sheet (4.6), global Search (4.7), export/import, usage-based reminders. Mockups exist for Today, Vehicle, Documents, Chores, Custom fields (PDF in docs/mockups).
  - Settings extras (doc 05 4.8): Settings now also shows Sync and backups (sync state, pending changes, last backup and warnings from /api/health), a Checklist templates link to the Add sheet, and About (server version). Test: apps/web/test/component/settings-extras.test.tsx.

- Chores (doc 05 4.4): packages/shared/src/chores.ts (completeChore with fixed / "X days after done" / weekdays, rotation, 10-min undo, weekly progress, rooms, checklist templates winter/spring/moving); apps/web Chores.tsx at /chores and /items/chore (progress card, room tabs, round checks, undo toast, add sheet, seasonal checklist). Stored in item.data, no server change. Not built: seasonal windows, rename/reorder rooms (rooms = defaults + ones used), edit chore sheet. `pnpm build` skipped (another vite process held the lock); typecheck, lint, unit, component pass.

- Daily digest (doc 05 5.1): server sends one notice per person per day at their digest time (Settings), listing overdue and next-7-days items they are assigned or watch and can see; none on empty days; respects category switch and quiet hours (a digest inside quiet hours is stored, not pushed). Taps open Today; Done/Snooze live on each item (iPhone shows no notification buttons). services/digest.ts, test in reminders.test.ts.

- Vehicle detail (doc 05 4.2) + usage-based reminders: packages/shared/src/vehicles.ts (logOdometer, projectUsageDue from 90-day average, completeService, presets, getVehicleSummary, derived dueDate so Today/digest pick it up); apps/web VehicleDetail.tsx (Next service card, odometer log, insurance renewal, maintenance list with Done sheet, history); Add accepts Vehicle. Stored in item.data, no server change. Not built: custom fields card (needs 4.5), linked documents, attachments on a service.

- Custom fields (doc 05 4.5): packages/shared/src/customFields.ts (field defs stored as items of type `fielddef`, so they sync with no server change; validateFieldValue, reorder, date reminder lead time via data.customDue which reminderRule now reads); apps/web CustomFields.tsx at /custom-fields (entity tabs, up/down reorder, delete with confirm, new-field card: Text, Number, Date, Choice, Link, Secret, "remind before" chips; owner/adult only; link in Settings) and CustomFieldsCard on Vehicle detail and generic item detail. Secret fields are masked and reveal needs Face ID/PIN, but values are NOT encrypted at rest yet. Not built: File type, Save as template / apply template, archive field, required toggle in the UI, server-side value validation.
- Add sheet (doc 05 4.6): packages/shared/src/quickAdd.ts (QUICK_TYPES, suggestDefaults, quickItem); apps/web Add.tsx is now a bottom sheet at /add with large choices (Reminder, Document -> /docs/new, Chore, Vehicle log, Bill, Note, From template), minimal form with a "More details" expander (repeat, notes, who can see, assignee), "Suggested: every 6 months or 5,000 mi" chip for oil/tires/etc. Vehicle log updates odometer and can record a service on an existing or new vehicle. Templates use the seasonal checklists. No server change. Not built: photo quick capture straight from the sheet (Document opens the existing add-document page), user-made templates (needs 4.5 templates). Build verified with `vite build --bypass-lock` (live vite watch holds the lock); 3 backup tests fail only while the live server holds port 8787.
- Search (doc 05 4.7): packages/shared/src/search.ts (`searchAll`: accent/case-insensitive word-prefix match over title, tags, notes, type and data text; title ranks first; skips deleted and field definitions); apps/web Search.tsx at /search (local, offline, type chips, recent searches in localStorage with Clear, extra client-side visibility check); server `GET /search?q=&type=` runs the same function over only rows the caller may see (test in visibility.test.ts). Not built: FlexSearch/FTS5 (in-house matcher, no new dependency), document-file text search, highlighting.

## Next 5 tasks
1. David tries everything on the phone and lists what to adjust; fix those first, one thread each.
2. Doc 05 gaps still open: export/import; Search, Add sheet and Settings extras had no mockups, so check them against David's taste.
3. Later: next document in the pack when David provides it; test Docker files on a machine with Docker.
4. Backlog items S1-S7.

## Open questions
- None. Tailscale name decided: `tiptap` (https://tiptap.tail5b0c9d.ts.net); renaming later means re-doing passkeys and Home Screen apps.

## Known issues
- Dockerfile and compose.yaml have never been built (no Docker daemon). Browser preview pane cannot register service workers (real Chromium can).
- Logs rotate per server start (14 daily files kept), not at midnight while running.
- Item updatedAt stays ISO (server time, used as the pull cursor); the hybrid logical clock is kept per field in `field_clocks`.
- Deleted files are not cleaned up yet (no delete endpoint); expiry and overdue notices respect quiet hours but are not re-sent after them.
- iPhone push ignores notification action buttons (tap opens the item instead).
- Passkey registration needs https or localhost; the preview pane cannot do passkeys (use the dev-only skip button with a PIN). Push to phones untested on real devices (needs tailscale serve).
- Setup/PIN attempt counters live in memory (restart clears them).
- Mockups arrived as a PDF; visual screenshot tests are still to do.
- Named agents (builder/tester/reviewer) load only in a new session; workers run as general-purpose on Sonnet.
- Dev servers may be left running on 8787/5173 for the Browser preview.

- Escalation (doc 05 5.1): housekeeping notifies the Owner once an item is overdue by ESCALATION_DAYS (default 3, 0 = off), once per item; ESCALATION_TO=watchers sends it to the item's watchers instead. Kind "escalation", category overdue. Private titles are hidden from people who cannot see them. Test in visibility.test.ts.
- Secret custom fields (doc 05 4.5) are encrypted at rest: the items route seals values of Secret field definitions with keys/files.key (AES-256-GCM, "enc1:" prefix) on create/update and opens them on read, so sync and the app still get plain text; the app still masks until Face ID/PIN unlock. Old plain values are sealed on next save. services/secrets.ts, test in items.test.ts. Not done: server-side reveal check (unlock stays a client gate).
- Doc 05 batch 2 (2026-12-15): scan-to-one-PDF (NewDocument "Combine N photos into one PDF", buildPdf in apps/web/src/lib/imaging.ts), server thumbnails (GET /api/files/:id/thumb, sharp, cached as <storedHash>.thumb; none for PDFs or sensitive files, client shows an icon), per-file "Keep offline" switch (Dexie offlineFiles table, KeepOffline.tsx; not offered for sensitive documents). Not built: PDF first-page thumbnails; offline copies are not refreshed if the file is replaced (renewal uses a new file id, so this is moot).
- Doc 05 leftovers (2026-12-15): custom fields now have a File type (value = file id, uploads via the pending-file queue; replaceTempId also swaps ids in `custom`), Required toggle (UI per field and on the card; the server checks values, not "required", so offline edits never bounce), Archive field (hidden, values kept; no restore list yet), Save as template / Apply template (items of type `fieldtemplate`, skips labels already defined), and server-side value validation (`checkCustom`, 400 `invalid_custom_field` on create/update, test in items.test.ts). Chores: seasonal windows (data.season MM-DD..MM-DD, may wrap New Year; off-season chores are hidden and the next due date jumps to the window start), Manage rooms sheet (rename updates chores, reorder; saved as an item of type `roomlist`), Edit chore sheet (all fields, season, delete). Add sheet: "Take a photo" button creates a Document (category Other) straight from the camera. Not built: PDF first-page thumbnails (needs a PDF renderer dependency, not cheap), restore of archived fields, "required" enforced on the server.
