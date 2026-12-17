# Order 001: Monorepo tooling + shared schemas
Branch: feat/phase1-foundation (create from main if missing)      Worker: builder (Sonnet 5.5)

## Goal
Create the pnpm monorepo root and `packages/shared` with Zod schemas, so server and web can share types.

## Read only
- CLAUDE.md
- docs/spec/01-master-build-spec.md sections 2, 3, 6 ("Field definition shape"), 7 (common columns), 8, 13
- docs/DECISIONS.md

## Create or edit
- package.json, pnpm-workspace.yaml (workspaces: apps/*, packages/*; allow build scripts only for packages that need them, e.g. better-sqlite3, esbuild)
- tsconfig.base.json (strict, noUncheckedIndexedAccess, ES2023, moduleResolution bundler)
- eslint.config.js (typescript-eslint flat config; no-explicit-any = error), .prettierrc, .prettierignore, .editorconfig, .env.example (DATA_DIR, PORT, TAILSCALE_HOST)
- packages/shared/{package.json, tsconfig.json, src/index.ts, src/schemas/common.ts, src/schemas/item.ts, src/schemas/field-definition.ts}
- packages/shared/test/schemas.test.ts

## Requirements
- Node >= 22 in "engines". Pin exact dependency versions (no ^ or ~). Latest stable versions.
- Root scripts: `check` = typecheck + lint + test + build across all workspaces (`pnpm -r`); `test`, `lint`, `typecheck`, `build`, `format`.
- common.ts: Id (UUIDv7 string), timestamps, sync columns from spec Â§4 (id, updatedAt, deletedAt, version, deviceId), householdId, userId.
- item.ts: Item, ItemCreate, ItemUpdate schemas with common columns from Â§7, `type` string, `data` and `custom` as JSON records. Export inferred types.
- field-definition.ts: FieldDefinition exactly per Â§6 and the full list of field types as a Zod enum.
- Shared builds to dist with types; also usable by workspace consumers.
- Unit tests: valid/invalid item, field-type enum, field definition required keys.

## Checks (must pass)
- pnpm install
- pnpm --filter @iadult/shared test
- pnpm --filter @iadult/shared typecheck, lint, build

## Out of scope
Server, web, database, auth, sync logic. Do not edit docs/ or CLAUDE.md.

## Report: STATUS / FILES / CHECKS / NOTES (max 5 lines), include exact library versions used.
