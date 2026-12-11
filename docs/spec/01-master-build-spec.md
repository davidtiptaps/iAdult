# iAdult 01 – Master Build Spec

**Pack position: 01.** Give document 00 first. Build only the foundation from this document: repo scaffold, tooling, shared schemas, a runnable empty app shell, and the decisions log. Do not build modules or features yet. Where a higher-numbered document disagrees with this one, the higher number wins. When done, run the Finish Protocol in 00 and ask David for **02 – Testing & Release Plan**.

_Paste this whole document into your coding AI (Claude Code, Cursor, etc.) as the project brief. Build in the phases listed at the end, one phase per session, and have the AI confirm each phase's acceptance criteria before moving on._

## 1. Role and goal

You are a senior full-stack TypeScript engineer. Build **iAdult**, a personal "life admin" hub for a single household. It is an iOS-installable web app (PWA) backed by a small server running on a Windows 11 PC. The phone and the PC talk over **Tailscale** only; nothing is exposed to the public internet.

iAdult is the one place to store important documents, track recurring obligations (car maintenance, bills, renewals), manage home chores and tasks, and get reminded at the right time. Everything must be extensible through **user-defined custom fields**.

## 2. Hard requirements

- **Language:** TypeScript everywhere (strict mode), in a pnpm monorepo.
- **Client:** a mobile-first PWA that is installable on iOS via Safari's Add to Home Screen, works offline, and syncs when the server is reachable.
- **Server:** Node.js 22 LTS on Windows 11, running as a background service that starts on boot.
- **Network:** the server binds to the Tailscale interface (or localhost behind `tailscale serve`). HTTPS is provided by Tailscale (MagicDNS name + `tailscale serve` / `tailscale cert`), which iOS requires for service workers and web push.
- **Single user first**, but design the schema with a `householdId` and `userId` so a partner can be added later.
- **Offline-first:** the phone must be fully usable without a connection. Changes queue locally and sync automatically.
- **Privacy:** all data stays on the user's own PC. No third-party analytics, no cloud services.
- **Custom fields** must be available on every major entity (see section 6).

## 3. Tech stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces: `packages/shared`, `apps/server`, `apps/web` |
| Shared | Zod schemas and inferred types, shared by client and server |
| Web | React + Vite + TypeScript, React Router, TanStack Query, Tailwind CSS, `vite-plugin-pwa` (Workbox) |
| Local client DB | Dexie (IndexedDB) as the offline store and sync queue |
| Server | Fastify + TypeScript |
| Server DB | SQLite via `better-sqlite3` with Drizzle ORM and migrations |
| Files | Stored on disk in a configurable data directory (default `C:\iAdultData\files`), metadata in SQLite |
| Scheduler | `croner` in the server process |
| Push | Web Push (VAPID) via the `web-push` package |
| Auth | WebAuthn passkeys (`@simplewebauthn`) with a PIN fallback; session cookies |
| Windows service | `node-windows` or NSSM, documented in the README |
| Tests | Vitest for unit tests, Playwright for a few end-to-end flows |

If you pick a different library for any row, say why in the README.

## 4. Architecture

```
iPhone (PWA, Dexie offline store)
      │  HTTPS over Tailscale
      ▼
Windows 11 PC ── Fastify API ── SQLite + file store
                   ├─ sync endpoint (push/pull changes)
                   ├─ scheduler (reminders, expiry checks)
                   └─ web-push sender
```

### Sync design

- Every syncable row has: `id` (UUIDv7), `updatedAt` (hybrid logical clock), `deletedAt` (soft delete), `version`, and `deviceId` of the last writer.
- The client keeps a local **outbox** of mutations. `POST /sync/push` sends them in order; `GET /sync/pull?since=<cursor>` returns server changes.
- **Conflict rule:** last-write-wins per field (not per row), using the hybrid logical clock. Custom-field values are merged per field key.
- The server is the source of truth for the pull cursor. Deletes are tombstones that are purged after 90 days.
- Files are uploaded separately (`PUT /files/:id`, resumable if practical) and referenced by row. The client caches files the user marks "keep offline".
- Show a small sync status indicator (synced, syncing, offline, error) and a manual "Sync now" button.

### Reminders and notifications

- The server scheduler evaluates reminder rules every minute and sends Web Push notifications.
- The iOS PWA also shows due items in an in-app "Today" view, so nothing depends on push alone (iOS push only works for Home Screen installed apps on iOS 16.4+).
- Notifications support actions: **Done**, **Snooze 1 day**, **Snooze 1 week**.

## 5. Modules (what iAdult contains)

Build the core first, then the optional modules. Each module is a set of entity types that share the common features in section 6.

### Core (Phase 1–3)

1. **Today / Dashboard**: overdue items, due today and this week, expiring documents, upcoming bills, quick-add button, pinned items.
2. **Reminders & Tasks**: one-off and recurring, by date, by interval (every 3 months), or by usage (every 5,000 km), with snooze, priority, notes, and linked items.
3. **Document Vault**: upload photos, PDFs, scans (camera capture on iOS), tag them, link them to any other item, set an **expiry date** with automatic reminders, full-text search of titles, tags and notes, optional encryption at rest for a "Sensitive" flag.
4. **Vehicles**: make, model, year, VIN, plate, odometer log, service history, maintenance schedule (oil change, tires, inspection, insurance renewal, registration), fuel and cost log, linked documents (title, insurance card, manuals).
5. **Home & Chores**: rooms and areas, recurring chores with assignees and rotation, seasonal checklists (smoke detector batteries, HVAC filter, gutters, water heater flush), appliance records with warranty and manuals.

### Money and obligations (Phase 4)

6. **Bills & Subscriptions**: provider, amount, billing cycle, due date, autopay flag, payment history, "cancel by" reminders, monthly and yearly totals.
7. **Insurance & Contracts**: policies (auto, home, health, life, renters) with provider, policy number, coverage, premium, renewal date, claims contact, and attached documents. Leases, loans, and warranties as contracts with end dates.
8. **Taxes & Finance admin**: yearly tax checklist, document collection per year, deadlines, list of accounts (name and institution only, never store full account numbers or card numbers).

### People, health, and life (Phase 5)

9. **Health & Appointments**: doctor, dentist, vet, and vision appointments, recurring check-up reminders, vaccination records, prescription refill reminders, provider contacts.
10. **Contacts & Service Providers**: plumber, mechanic, landlord, insurer, with phone, email, notes, and linked jobs and invoices.
11. **Pets**: vet visits, vaccines, medication, food, licenses.
12. **Important Dates & IDs**: passport, driver's license, visa, and other ID **expiry tracking** (store the expiry date and a scan, not just numbers), birthdays and anniversaries with gift reminders.
13. **Warranties & Receipts**: purchase date, store, price, warranty end, receipt photo, serial number.
14. **Home Inventory**: items by room with value and photo, useful for insurance claims.
15. **Emergency Card**: one screen with emergency contacts, medical notes, insurance details, and key document links, available offline and behind a quick unlock.
16. **Life Checklists**: templates such as moving, buying a car, new job, having a baby, travel prep, and "annual adult review". Users can clone and edit them.
17. **Notes & Lists**: freeform notes, shopping and packing lists, linked to any item.
18. **Travel**: trips, bookings, itineraries, visa and passport validity checks, document links.
19. **Goals & Habits (optional)**: simple streaks for things like "review budget monthly".

### Do not build

- A password manager. Link to the user's existing one instead.
- Storage of full card, bank account, SSN, or passport numbers in plain fields. If the user wants them, they must use an encrypted "Sensitive" custom field (see section 6).

## 6. Custom fields system

Custom fields are a first-class feature, not an afterthought.

### Concepts

- **Field definition**: created by the user, scoped to an **entity type** (vehicle, document, chore, bill, and so on) and optionally to a **category or template** within it (for example, only for vehicles tagged "motorcycle").
- **Field value**: stored per item and per field definition.
- Fields can be added, renamed, reordered, hidden, archived, and (with a warning) deleted. Archiving keeps old values.

### Supported types

`text`, `longText`, `number`, `currency`, `percent`, `date`, `dateTime`, `boolean`, `select`, `multiSelect`, `url`, `phone`, `email`, `rating`, `duration`, `location` (free text address), `file` (link to a vault document), `relation` (link to another item), and `secret` (encrypted at rest and masked in the UI until the user taps to reveal).

### Field definition shape (Zod)

```
FieldDefinition {
  id, householdId,
  entityType,            // 'vehicle' | 'document' | ...
  templateId?,           // optional sub-category scope
  key,                   // stable slug, unique per entityType
  label, helpText?,
  type,                  // see supported types
  required, defaultValue?,
  options?,              // for select / multiSelect
  validation?,           // min, max, regex, unit, precision
  showInList,            // show as a column or chip in list views
  searchable,
  order, archivedAt?
}
```

### Storage

- Each entity table has a `custom` JSON column of `{ [fieldKey]: value }`, plus a `customMeta` entry for the definition version.
- The server validates values against the field definitions on every write.
- Reminders can be driven by custom date fields: any `date` field can have a rule such as "remind me 30 days before this date".
- Provide **templates**: a user can save a set of field definitions as a template (for example "Motorcycle" or "Rental property") and apply it when creating an item.
- Seed sensible default templates, all editable.
- Include a **Settings → Custom fields** screen with drag-to-reorder, type picker, option editor, and a live preview.

## 7. Shared features for every entity

- Common columns: `id`, `title`, `notes`, `tags`, `status`, `createdAt`, `updatedAt`, `deletedAt`, `archivedAt`, `pinned`.
- **Links** between any two items (a car links to its insurance policy, its manual, and its service providers).
- **Attachments** (photos and files from the vault).
- **Reminder rules** attached to any date field, interval, or usage counter.
- **Activity log** per item (who changed what, when).
- **Global search** with filters by type, tag, and date.
- **Import and export**: full export to a ZIP (JSON + files) and JSON/CSV import. Also a nightly automatic backup of the SQLite DB and files to a configurable folder.
- **Recycle bin** with 30-day restore.

## 8. Data model (starting point)

Core tables: `households`, `users`, `devices`, `passkeys`, `sessions`, `items` (generic base with `type`), `field_definitions`, `templates`, `links`, `attachments`, `files`, `reminder_rules`, `reminder_events`, `push_subscriptions`, `activity_log`, `sync_changes`.

Decide whether to use one generic `items` table with a `type` column and typed JSON payload, or separate tables per entity. **Recommended:** a generic `items` table (`id`, `type`, `title`, `data` JSON validated by per-type Zod schemas, `custom` JSON, standard columns). It keeps sync, search, links, attachments, and reminders uniform and makes new modules cheap to add. Add dedicated tables only for high-volume logs (odometer readings, payments, fuel entries).

## 9. API outline

- `POST /auth/passkey/register`, `/auth/passkey/login`, `/auth/pin`, `POST /auth/logout`
- `GET/POST/PATCH/DELETE /items` (filter by type, tag, status, date)
- `GET/POST/PATCH/DELETE /field-definitions`, `/templates`
- `POST /sync/push`, `GET /sync/pull`
- `PUT/GET /files/:id`
- `GET/POST /reminders`, `POST /reminders/:id/snooze`, `/done`
- `POST /push/subscribe`, `DELETE /push/subscribe`
- `GET /search?q=`
- `POST /export`, `POST /import`, `POST /backup`
- `GET /health`

All request and response bodies use the shared Zod schemas. Generate an OpenAPI spec from them.

## 10. UX requirements

- Mobile-first, one-handed use, large tap targets, safe-area aware, dark mode.
- Bottom tab bar: **Today**, **Items** (browse by module), **Add** (quick capture), **Search**, **Settings**.
- Quick capture: snap a photo of a document, pick a type and expiry date, done in under 10 seconds.
- Pre-filled smart defaults, for example selecting "Oil change" on a vehicle suggests every 6 months or 5,000 miles.
- Support miles/km, and the user's locale for dates and currency.
- Accessible: semantic HTML, labels, sufficient contrast, reduced-motion support.
- Clean, calm visual style, no clutter. Empty states explain what each module is for and offer a template.

## 11. Security

- Bind only to the Tailscale interface or localhost; refuse requests from other interfaces.
- Passkey login with a PIN fallback, session cookies set `HttpOnly`, `Secure`, `SameSite=Strict`, rate-limited login attempts.
- Optional app lock on the PWA (Face ID through WebAuthn or PIN) after a timeout.
- Encrypt `secret` fields and files flagged Sensitive with AES-256-GCM using a key derived from a master passphrase (Argon2id) that is entered at server start or stored with Windows DPAPI. Document the tradeoff.
- Validate all inputs with Zod, sanitize file names, limit upload size and types, and serve files with safe headers.
- Never log secrets or document contents.
- Keep dependencies minimal and pinned.

## 12. Windows 11 server setup (deliver in the README)

- Install steps: Node 22, pnpm, clone, `pnpm install`, `pnpm build`.
- Environment config via a `.env` file (`DATA_DIR`, `PORT`, `VAPID` keys, `TAILSCALE_HOST`).
- Run as a Windows service that auto-starts and restarts on failure.
- Tailscale: enable MagicDNS and HTTPS certificates, then expose with `tailscale serve --bg https / http://localhost:<port>`; include the iPhone steps (install the Tailscale app, open the URL in Safari, Share → Add to Home Screen, then enable notifications).
- A scripted nightly backup using Windows Task Scheduler and instructions for restoring.
- Note that the PC must be on, or the phone will work offline and sync later.

## 13. Quality requirements

- Strict TypeScript, ESLint and Prettier, no `any` without a comment.
- Unit tests for: sync conflict resolution, recurrence and reminder calculation, custom-field validation, and permission checks.
- A few Playwright tests: create an item with a custom field offline, then sync; document expiry reminder fires; snooze works.
- Database migrations with Drizzle; seed script with demo data.
- A `README.md`, an `ARCHITECTURE.md`, and a `docs/DECISIONS.md` that records each major choice.
- Conventional commits, small focused commits.

## 14. Build phases

Complete each phase fully, run the tests, and summarize before proceeding.

1. **Foundation**: monorepo, shared schemas, Fastify server with SQLite and migrations, auth (PIN first), basic PWA shell, generic items CRUD, Tailscale and Windows service docs.
2. **Offline and sync**: Dexie store, outbox, push/pull sync with field-level LWW, sync status UI, tests.
3. **Reminders and Today**: reminder rules (date, interval, usage), scheduler, Web Push, snooze and done actions, Today dashboard.
4. **Custom fields**: definitions, templates, validation, UI editor, field-driven reminders, secret fields.
5. **Document Vault**: camera capture, file upload and caching, tags, expiry tracking, search, encryption for Sensitive.
6. **Vehicles and Home & Chores**: modules with schedules, logs, seeded templates, linked items.
7. **Money and obligations**: bills, subscriptions, insurance, contracts.
8. **People, health, life**: remaining modules, Emergency Card, life checklists.
9. **Polish and safety**: passkeys, app lock, export/import, nightly backup, accessibility pass, performance pass, full test run.

## 15. Acceptance criteria (final)

- Installed on an iPhone from the Tailscale URL, the app works offline and syncs automatically when back on Tailscale.
- I can create a vehicle, add an "Oil change every 6 months or 5,000 miles" rule, and receive a push notification with Done and Snooze actions.
- I can scan a passport, set its expiry, and be reminded 6 months before.
- I can create a custom field (for example "Tire size" on vehicles), add it to a template, and see it in list and detail views and in search.
- The server survives a PC reboot and restart without data loss, and a restore from backup works.
- No endpoint is reachable from outside the Tailscale network.

## 16. First instruction to the coding AI

> Read this entire spec. Before writing code, reply with: (1) any questions or ambiguities, (2) risks you see (especially iOS PWA push and offline limits), and (3) the exact repo structure you will create. Then start **Phase 1** and stop for review when its acceptance checks pass.
