# Order 003: Empty PWA shell with 5 tabs
Branch: feat/phase1-foundation      Worker: builder (Sonnet 5.5)

## Goal
A runnable, installable-ready React PWA in `apps/web` with the bottom tab bar (Today, Items, Add, Search, Settings) and empty screens.

## Read only
- CLAUDE.md
- docs/spec/01-master-build-spec.md sections 3 (Web row), 10
- packages/shared/src/index.ts
- root package.json, tsconfig.base.json, eslint.config.js

## Create or edit
- apps/web/{package.json, tsconfig.json, vite.config.ts, index.html}
- apps/web/public/ (plain placeholder icons 192/512 + apple-touch-icon 180, simple dark square; real icon comes in doc 05)
- apps/web/src/{main.tsx, App.tsx, index.css}
- apps/web/src/components/TabBar.tsx
- apps/web/src/routes/{Today,Items,Add,Search,Settings}.tsx
- apps/web/src/lib/api.ts
- apps/web/test/TabBar.test.tsx

## Requirements
- React + Vite + TypeScript, React Router, TanStack Query, Tailwind CSS, vite-plugin-pwa (manifest: name "iAdult", display standalone, dark theme color; autoUpdate service worker).
- Mobile-first, safe-area insets, large tap targets (min 44px), dark mode via prefers-color-scheme, semantic nav with aria-current, reduced-motion respected.
- Each screen: a heading and a one-line empty state explaining what it is for.
- Settings screen shows server status from `GET /api/health` via TanStack Query (Vite dev proxy `/api` → http://127.0.0.1:8787, strip `/api`). Show "Server: OK" or "Server: offline".
- Scripts: dev (port 5173, host 127.0.0.1), build, preview, test (Vitest + Testing Library, jsdom), typecheck, lint.
- Test: tab bar renders 5 labelled links and marks the active one.

## Checks (must pass)
- pnpm --filter @iadult/web test, typecheck, lint, build

## Out of scope
Dexie, sync, auth, real data screens, real app icon. Do not edit apps/server.

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines)
