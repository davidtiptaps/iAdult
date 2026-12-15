import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const households = sqliteTable('households', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  timezone: text('timezone'),
  units: text('units').notNull().default('km'),
  currency: text('currency').notNull().default('USD'),
  createdAt: text('created_at').notNull(),
});

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => households.id),
  name: text('name').notNull(),
  initials: text('initials').notNull().default(''),
  color: text('color').notNull().default('#4f46e5'),
  role: text('role').notNull().default('member'),
  /** active | invited | deactivated. A deactivated user may carry deactivatedAt for the 30-day grace. */
  status: text('status').notNull().default('invited'),
  pinHash: text('pin_hash'),
  recoveryHash: text('recovery_hash'),
  locale: text('locale').notNull().default('en'),
  timezone: text('timezone'),
  /** Owner-granted access to sensitive documents (Owner always has it). */
  canSeeSensitive: integer('can_see_sensitive', { mode: 'boolean' }).notNull().default(false),
  /** Idle minutes before the app asks for Face ID or PIN again. */
  appLockMinutes: integer('app_lock_minutes').notNull().default(5),
  deactivatedAt: text('deactivated_at'),
  /** Set when the Owner deletes the user; private items are removed 30 days later. */
  deleteRequestedAt: text('delete_requested_at'),
  lastSeenAt: text('last_seen_at'),
  createdAt: text('created_at').notNull(),
});

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    householdId: text('household_id')
      .notNull()
      .references(() => households.id),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    type: text('type').notNull(),
    title: text('title').notNull(),
    notes: text('notes'),
    tags: text('tags', { mode: 'json' }).$type<string[]>().notNull(),
    status: text('status'),
    data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    custom: text('custom', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
    pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    deletedAt: text('deleted_at'),
    archivedAt: text('archived_at'),
    version: integer('version').notNull().default(1),
    deviceId: text('device_id').notNull(),
    /** household | private | shared. userId above is the owner (ownerId in the API). */
    visibility: text('visibility').notNull().default('household'),
    sensitive: integer('sensitive', { mode: 'boolean' }).notNull().default(false),
    assigneeId: text('assignee_id'),
    watcherIds: text('watcher_ids', { mode: 'json' }).$type<string[]>().notNull().default([]),
    /** { userIds: string[] } alternating weekly, or null. */
    rotation: text('rotation', { mode: 'json' }).$type<{ userIds: string[] } | null>(),
    /** Last editor, for the small "edited by X" note. */
    editedBy: text('edited_by'),
    /** Per-field hybrid logical clock of the last accepted write (field-level last-write-wins). */
    fieldClocks: text('field_clocks', { mode: 'json' }).$type<Record<string, string>>().notNull().default({}),
  },
  (t) => [index('items_household_type_idx').on(t.householdId, t.type)],
);

export const itemAccess = sqliteTable(
  'item_access',
  {
    itemId: text('item_id')
      .notNull()
      .references(() => items.id),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    level: text('level').notNull().default('view'),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.userId] })],
);

export const userPrefs = sqliteTable('user_prefs', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id),
  quietHoursStart: text('quiet_hours_start').notNull().default('22:00'),
  quietHoursEnd: text('quiet_hours_end').notNull().default('07:00'),
  digestTime: text('digest_time').notNull().default('08:00'),
  categories: text('categories', { mode: 'json' }).$type<Record<string, boolean>>().notNull(),
  units: text('units', { mode: 'json' }).$type<Record<string, string>>().notNull(),
});

export const passkeys = sqliteTable('passkeys', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id),
  credentialId: text('credential_id').notNull().unique(),
  publicKey: text('public_key').notNull(),
  counter: integer('counter').notNull().default(0),
  transports: text('transports', { mode: 'json' }).$type<string[]>(),
  deviceLabel: text('device_label').notNull().default(''),
  createdAt: text('created_at').notNull(),
});

export const devices = sqliteTable('devices', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id),
  label: text('label').notNull(),
  userAgent: text('user_agent').notNull().default(''),
  trusted: integer('trusted', { mode: 'boolean' }).notNull().default(true),
  lastSeenAt: text('last_seen_at').notNull(),
  revokedAt: text('revoked_at'),
  pushSubscription: text('push_subscription', { mode: 'json' }).$type<Record<string, unknown> | null>(),
});

export const sessions = sqliteTable('sessions', {
  /** sha256 of the cookie token; the token itself is never stored. */
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id),
  deviceId: text('device_id')
    .notNull()
    .references(() => devices.id),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
  /** Sensitive documents need a fresh unlock; valid for a short window. */
  unlockedUntil: text('unlocked_until'),
});

export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  householdId: text('household_id')
    .notNull()
    .references(() => households.id),
  name: text('name').notNull(),
  role: text('role').notNull(),
  startingVisibility: text('starting_visibility').notNull().default('household'),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: text('expires_at').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
  acceptedAt: text('accepted_at'),
  revokedAt: text('revoked_at'),
});

/** One-time setup / owner-reset links (hashed). */
export const setupTokens = sqliteTable('setup_tokens', {
  id: text('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  kind: text('kind').notNull().default('setup'),
  expiresAt: text('expires_at').notNull(),
  usedAt: text('used_at'),
  createdAt: text('created_at').notNull(),
});

export const auditLog = sqliteTable('audit_log', {
  id: text('id').primaryKey(),
  actorId: text('actor_id'),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id'),
  at: text('at').notNull(),
  /** Never contains titles of private items. */
  metaRedacted: text('meta_redacted', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
});

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id),
  kind: text('kind').notNull(),
  category: text('category').notNull().default('general'),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  itemId: text('item_id'),
  data: text('data', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
  createdAt: text('created_at').notNull(),
  readAt: text('read_at'),
  pushedAt: text('pushed_at'),
});

/** Tombstones for users who lost access to a row because its visibility changed. */
export const accessTombstones = sqliteTable('access_tombstones', {
  id: text('id').primaryKey(),
  itemId: text('item_id').notNull(),
  userId: text('user_id').notNull(),
  at: text('at').notNull(),
});

/** Mutations the server has already handled, so a retried push is harmless. */
export const syncMutations = sqliteTable('sync_mutations', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  status: text('status').notNull(),
  reason: text('reason'),
  at: text('at').notNull(),
});

/** One row per reminder that has been announced, so the same due date never notifies twice. */
export const reminderEvents = sqliteTable(
  'reminder_events',
  {
    id: text('id').primaryKey(),
    itemId: text('item_id').notNull(),
    dueDate: text('due_date').notNull(),
    /** due | overdue */
    kind: text('kind').notNull(),
    userId: text('user_id').notNull(),
    at: text('at').notNull(),
  },
  (t) => [uniqueIndex('reminder_events_unique').on(t.itemId, t.dueDate, t.kind, t.userId)],
);

/** Uploaded files. The bytes live in DATA_DIR/files/<first 2 hex>/<storedHash>; sensitive ones are encrypted there. */
export const files = sqliteTable('files', {
  id: text('id').primaryKey(),
  householdId: text('household_id').notNull(),
  uploaderId: text('uploader_id').notNull(),
  name: text('name').notNull(),
  mime: text('mime').notNull(),
  /** Size of the original bytes. */
  size: integer('size').notNull(),
  /** SHA-256 of the original bytes. */
  contentHash: text('content_hash').notNull(),
  /** SHA-256 of the bytes as stored (differs from contentHash when encrypted); also the file name on disk. */
  storedHash: text('stored_hash').notNull(),
  sensitive: integer('sensitive', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
});
