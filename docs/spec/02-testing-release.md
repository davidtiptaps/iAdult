# iAdult 02 – Testing & Release Plan

**Pack position: 02.** Inside this document, "Doc 1" means 03 Server, "Doc 2" means 04 Household, "Doc 3" means 05 Layout & Backend. From this document, set up only: test tooling, `pnpm check` and `pnpm e2e`, fixed-clock helpers, the seed script, the environments, and the written v0.1 backlog. Do not build app features yet. When done, run the Finish Protocol in 00 and ask David for **03 – Server Setup & Hosting**.

_Prompt-ready brief for a coding AI. Defines what the first testable version (the "basic construct") is, how every layer is tested, and how releases move from the laptop to a Linux server while features keep being added. Companion docs: Doc 1 (Server), Doc 2 (Household & Users), Doc 3 (Layout & Backend)._

## 1. Goal

1. Reach a **small but real, testable version** (v0.1) quickly, usable by the household.
2. Keep it **safe to change**: every later feature is added behind tests, with data never at risk.
3. Make releases boring: one command to test, one to release, one to roll back.

## 2. The basic construct (v0.1 "Walking skeleton")

The smallest slice that proves the whole architecture end to end. Build and test this before any other feature.

| Area | Included in v0.1 |
|---|---|
| Server | Runs on the laptop, one process serves API and PWA, data folder, migrations, `/health`, nightly backup |
| Network | Reachable from an iPhone over Tailscale with HTTPS |
| Users | First-run setup, one Owner, passkey or PIN sign-in, one invited second user |
| Data | Generic items with title, notes, tags, due date; one custom field type (text) |
| Offline and sync | Create and edit offline on the phone, sync on reconnect, field-level conflict rule |
| Reminders | One recurring reminder rule, Web Push notification with Done and Snooze |
| Documents | Upload one photo or PDF, attach to an item, set an expiry, view it again |
| UI | Design tokens, the Today screen, one list and detail screen, bottom bar, light theme |

Everything else (vehicles, chores module, full custom-field editor, dark theme, search, checklists) comes in later releases.

**v0.1 is "done" when** the acceptance scenario in section 10 passes on a real iPhone and a second device.

## 3. Test pyramid

| Layer | Tool | What it covers | When it runs |
|---|---|---|---|
| Unit | Vitest | Pure logic in `packages/shared` and server services | Every save and every commit |
| Integration | Vitest + Fastify `inject` + temp SQLite | API routes, permissions, migrations, sync, scheduler | Every commit |
| Component | Vitest + Testing Library | UI components in light and dark | Every commit |
| End to end | Playwright (WebKit and Chromium, mobile viewport 390x844) | Full flows against a real server | Before merge and before release |
| Visual | Playwright screenshots | Match against approved mockup screenshots | Before release |
| Accessibility | axe via Playwright | Contrast, labels, focus, roles | Before release |
| Manual device | Checklist on real iPhone | PWA install, push, camera, offline, Face ID | Every release |

Rules: new code needs tests in the same change; a bug fix starts with a failing test; tests use fixed clocks and seeded random values so they never flake; no test depends on the network.

## 4. What must be unit tested (highest value first)

1. **Permission and visibility rules** (`authorize()`): every cell of the role table in Doc 2, plus private and shared item cases.
2. **Reminder engine:** date, interval, usage, and window rules; time zones and daylight saving changes; snooze; quiet hours; month-end edge cases (an interval from January 31).
3. **Sync merge:** field-level last-write-wins, tombstones, duplicate pushes, out-of-order batches, clock skew.
4. **Custom field validation:** every type, required, min and max, option lists, secret masking.
5. **`formatDueText`** and other text builders, in English and in miles and kilometers.
6. **Recurrence and rotation:** next occurrence after completion, rotation among users, skipped periods.
7. **Usage projection:** odometer-based due date estimates with few and many readings.
8. **Config validation and path handling** on Windows-style and Linux-style paths.

## 5. Integration and data tests

- **Migrations:** apply all migrations to an empty database; apply to a database seeded by the previous release; verify a data checksum before and after. Each migration has a rollback note and a pre-migration backup is taken automatically.
- **Backup and restore round trip:** seed data and files, back up, wipe, restore, compare checksums, run `iadult doctor`.
- **Permissions at the API:** private items return 404 to other users on item, file, search, link, and sync endpoints.
- **Sync end to end:** two simulated clients edit the same item offline, then reconcile; deletion on one client reaches the other.
- **Scheduler:** with a controllable clock, rules fire exactly once, survive a server restart, and do not double-send.
- **Push:** a fake push service verifies payloads and action handling.
- **Upload limits:** oversize, wrong type, path tricks, and unreadable files are rejected cleanly.
- **Load sanity:** 10,000 items and 2,000 documents keep list screens and sync pulls under 300 ms and 1 s respectively on the laptop.

## 6. End-to-end scenarios (Playwright)

Name each test after the user story.

1. First run: open the setup link, create the household, register sign-in, see the Today screen.
2. Create an item offline, go online, see it on the server and on a second browser context.
3. Create a recurring reminder, advance the fake clock, receive the notification event, tap Done, see the next date.
4. Upload a document with an expiry, see it in "Needs attention" when the expiry is within the window.
5. Invite a second user, accept, verify they cannot see the first user's private item.
6. Toggle a reminder tile off and verify no notification fires.
7. Edit the same item on two devices offline and verify the merged result and the "edited by" note.
8. Sign out a device from another device and verify the session ends.

## 7. Manual device checklist (real iPhone, every release)

- Open the Tailscale URL in Safari, **Add to Home Screen**, launch from the icon (full screen, correct icon and name).
- Safe areas look right with the notch and home indicator; keyboard does not cover inputs.
- Notifications: permission prompt, a received reminder with Done and Snooze actions, behavior when the app is closed and when the phone is locked.
- Camera capture and photo library upload; large photo is resized.
- Airplane mode: open the app, edit, close, reopen, reconnect, verify sync.
- Passkey sign-in with Face ID, PIN fallback, app lock after idle.
- Rotation and text size changes (Dynamic Type) do not break layouts.
- Update flow: the "Update ready" toast appears and applies without losing a draft.

## 8. Environments

| Environment | Purpose | Data |
|---|---|---|
| **dev** | Daily coding, hot reload | Throwaway seeded data in a temp folder |
| **test** | Automated runs | In-memory or temp, created per run |
| **staging** | Rehearse a release on the real machine | A copy of real data in `iAdultData-staging`, a different port and a second `tailscale serve` path or name |
| **prod** | The household's real data | `DATA_DIR` as in Doc 1 |

Never point dev or test at prod data. Staging is refreshed from the latest prod backup before each release rehearsal.

## 9. Release process

**Versioning:** semantic versions, `v0.1.0`, `v0.2.0`, and so on. Pre-1.0, minor versions may add features; patch versions are fixes only. Keep `CHANGELOG.md` in plain language.

**Branching:** trunk-based. `main` is always releasable. Short feature branches, one pull request per work item, merged only when checks pass. Tag each release.

**Quality gate (single command `pnpm check`):** type check, lint, unit, integration, component tests, build. A second command `pnpm e2e` runs Playwright. A release is blocked if either fails.

**Release steps (documented as a script `scripts/release.sh` or `.ps1`):**

1. Update changelog and version, tag.
2. Run the full gate and visual and accessibility checks.
3. **Back up prod**, then deploy to **staging** from that backup, run migrations, run smoke tests (`/health`, login, sync, upload, reminder).
4. Walk the manual device checklist on staging.
5. Deploy to prod with the update script from Doc 1 (backup, migrate, restart).
6. Verify `/health`, send a test notification, check that the version shown in Settings matches the tag.
7. Keep the previous build and the pre-release backup for 14 days.

**Rollback:** `iadult rollback` stops the server, restores the previous build, and, if a migration ran, restores the pre-migration backup (documented loss window: edits since the release). Migrations should be backward compatible for one version where possible (add columns, avoid destructive drops until the next release).

**Feature flags:** a simple `features` table or config list lets unfinished modules ship hidden, so incomplete work can be merged to `main` safely.

## 10. Acceptance scenario for v0.1

On a Windows 11 laptop:

1. Follow the README from a clean clone; server running and reachable over Tailscale in under 30 minutes.
2. Owner creates the household on an iPhone, installs the app to the Home Screen.
3. A second person is invited and signs in on a second device.
4. Owner creates a reminder "Test smoke alarms, monthly" assigned to the second person, who receives the notification and taps Done.
5. Owner uploads a photo of a document with an expiry date 20 days out; it appears in "Needs attention".
6. Owner puts the phone in airplane mode, adds three items, reconnects; they appear on the second device.
7. Laptop is rebooted; the server returns on its own; nothing is lost.
8. A backup is restored into a fresh data folder and all of the above data is present.

## 11. After v0.1: continuing feature work safely

Each feature follows the same loop: **spec snippet, tests first, implement, e2e scenario, update docs, flag, release.**

Suggested roadmap (each a minor version):

| Version | Theme |
|---|---|
| 0.2 | Custom fields (full editor, templates, field-driven reminders) |
| 0.3 | Document vault (scan, search, sensitive documents, renewals) |
| 0.4 | Vehicles and maintenance (odometer, usage rules) |
| 0.5 | Home and chores (rotation, checklists, weekly progress) |
| 0.6 | Bills, subscriptions, insurance, contracts |
| 0.7 | Dark theme, accessibility pass, search, quick capture polish |
| 0.8 | Linux server migration, hardening, monitoring |
| 0.9 | Beta period with the whole household, bug fixing |
| 1.0 | Stable: documented backups, restore drill, full test suite |

Definition of done for any feature: tests written and green, permissions and visibility covered, works offline, mockup match checked, docs updated, manual device checklist passed for any UI change, no new warnings.

## 12. Bug handling

- Report in a `BUGS.md` or an issue list with: steps, expected, actual, device, version.
- Priority: **P0** data loss or security (fix immediately, patch release), **P1** a core flow broken, **P2** annoying, **P3** polish.
- Every P0 and P1 fix ships with a regression test.
- Add an in-app "Report a problem" button that attaches the version, sync state, and the last 50 log lines, never any item content.

## 13. Prompt to give the coding AI

> Read this document. First build the v0.1 walking skeleton exactly as scoped in section 2, test-first. Set up `pnpm check`, `pnpm e2e`, the fixed-clock test helpers, the seed script, and the environments before writing features. After each work item, run the quality gate and report pass or fail with the shortest useful summary. Do not start the next roadmap version until the v0.1 acceptance scenario passes and I have confirmed it on my iPhone.
