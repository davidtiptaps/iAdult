# Architecture

## Overview

```
iPhone (PWA, Dexie offline store)
      |  HTTPS over Tailscale
      v
Windows 11 PC -- Fastify API -- SQLite + file store
                   |- sync endpoint (push/pull changes)
                   |- scheduler (reminders, expiry checks)
                   `- web-push sender
```

## Packages

| Package | Owns |
|---|---|
| `packages/shared` | Zod schemas and inferred types used by both client and server |
| `apps/server` | Fastify API, SQLite via better-sqlite3 and Drizzle, migrations, seed script |
| `apps/web` | React PWA shell: routing, data fetching, styling, service worker |

## Generic items table

Entities share one `items` table (`id`, `type`, `title`, `data` JSON validated by per-type Zod schemas, `custom` JSON, standard columns).
This keeps sync, search, links, attachments and reminders uniform and makes new modules cheap.
Dedicated tables are added only for high-volume logs (odometer readings, payments, fuel entries).

## Now and later

| Phase | Status |
|---|---|
| 1 Foundation: monorepo, shared schemas, server and migrations, PWA shell, items CRUD | In progress |
| 1 Auth (PIN), Windows service and Tailscale docs | Docs 03 and 04 |
| 2 Offline store and sync | Later |
| 3 Reminders and Today | Later |
| 4 to 9 Custom fields, vault, modules, polish | Later |
