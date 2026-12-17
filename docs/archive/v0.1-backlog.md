# Backlog – v0.1 "walking skeleton"

Source: docs/spec/02-testing-release.md §2 (scope) and §10 (acceptance). Each line becomes one
work order (≤ 8 files, ≤ 300 lines) when its document is active. Owner doc in brackets; the
later document wins where it disagrees. Do not start v0.2 until David confirms v0.1 on his iPhone.

## Server & network [03]
- [ ] S1 One process serves API + built PWA; production start command
- [ ] S2 Real data folder C:\iAdultData; pre-migration backup before each migration
- [ ] S3 Nightly backup (DB + files) to a configured folder; restore command; `iadult doctor`
- [ ] S4 Auto-start on boot, restart on failure (signed tool preferred, see doc 00 §7)
- [ ] S5 Tailscale HTTPS (`tailscale serve`) and the iPhone install steps in README
- [ ] S6 Staging instance (C:\iAdultData-staging, port 8788) + release steps 3–7 + `iadult rollback`
- [ ] S7 Version shown in Settings; feature-flag list

## People [04]
- [ ] P1 First-run setup link → create household + Owner
- [ ] P2 PIN sign-in, session cookies, rate limit; passkey sign-in
- [ ] P3 Invite a second user; accept on a second device (laptop browser for now)
- [ ] P4 `authorize()` with full role-table unit tests; private items 404 for others
- [ ] P5 Sign out a device from another device

## Data, sync, offline [01 Phase 2, 05]
- [ ] D1 Items: title, notes, tags, due date; one custom field type (text)
- [ ] D2 Dexie offline store + outbox; HLC timestamps
- [ ] D3 /sync/push and /sync/pull with field-level last-write-wins, tombstones; "edited by" note
- [ ] D4 Sync status indicator + "Sync now"

## Reminders [01 Phase 3, 05]
- [ ] R1 One recurring reminder rule (e.g. monthly), assignee
- [ ] R2 Scheduler with injectable clock; fires once, survives restart, no double-send
- [ ] R3 Web Push (VAPID): subscribe, send; tapping opens the item with Done / Snooze (DECISIONS)
- [ ] R4 Reminder tile on/off

## Documents [05]
- [ ] F1 Upload one photo or PDF (camera or library), attach to item, size/type limits
- [ ] F2 Expiry date → "Needs attention" within the window; view file again

## UI [05]
- [ ] U1 Design tokens, light theme, real app icon (ask David for mockups + icon)
- [ ] U2 Today screen, one list screen, one detail screen, bottom bar

## Tests for v0.1 (doc 02 §6, one Playwright test per story)
- [ ] E1 First run → Today screen
- [ ] E2 Item offline → online → visible in second browser context
- [ ] E3 Recurring reminder + fake clock → notification event → Done → next date
- [ ] E4 Document expiry → "Needs attention"
- [ ] E5 Second user cannot see a private item
- [ ] E6 Reminder tile off → no notification
- [ ] E7 Same item edited on two devices offline → merged + "edited by"
- [ ] E8 Sign out a device remotely

## v0.1 acceptance (doc 02 §10) – run on the iPhone 13 + laptop browser
- [ ] A1–A8 as written in §10, then David confirms on his iPhone
