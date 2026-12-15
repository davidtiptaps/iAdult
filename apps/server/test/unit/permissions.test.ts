import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  authorize,
  canSeeItem,
  exportScope,
  type Actor,
  type ItemResource,
  type Role,
} from '../../src/auth/permissions.js';

const user = (role: Role, extra: Partial<Actor> = {}): Actor => ({
  id: `u-${role}`,
  role,
  status: 'active',
  canSeeSensitive: false,
  ...extra,
});
const owner = user('owner');
const adult = user('adult');
const member = user('member');
const viewer = user('viewer');
const all = [owner, adult, member, viewer];

const household = (ownerId: string, extra: Partial<ItemResource> = {}): ItemResource => ({
  ownerId,
  visibility: 'household',
  ...extra,
});

describe('permission matrix (doc 04 section 4)', () => {
  // [action, resource, owner, adult, member, viewer]
  const rows: Array<[string, Parameters<typeof authorize>[1], ItemResource | undefined, boolean[]]> = [
    ['see household item', 'item:view', household('someone'), [true, true, true, true]],
    ['create item', 'item:create', undefined, [true, true, true, false]],
    ['edit someone else household item', 'item:edit', household('x'), [true, true, false, false]],
    ['edit own item', 'item:edit', household('u-member'), [true, true, true, false]],
    ['edit item assigned to them', 'item:edit', household('x', { assigneeId: 'u-member' }), [true, true, true, false]],
    ['complete assigned chore', 'item:complete', household('x', { assigneeId: 'u-member' }), [true, true, true, false]],
    ['complete unassigned chore', 'item:complete', household('x'), [true, true, false, false]],
    ['delete shared item (not own)', 'item:delete', household('x'), [true, true, false, false]],
    ['delete own item', 'item:delete', household('u-member'), [true, true, true, false]],
    ['upload document', 'document:upload', undefined, [true, true, true, false]],
    ['mark private', 'item:markPrivate', undefined, [true, true, true, false]],
    ['create custom fields and templates', 'field:create', undefined, [true, true, false, false]],
    ['invite, remove, change roles', 'user:manage', undefined, [true, false, false, false]],
    ['sensitive documents (not granted)', 'sensitive:view', undefined, [true, false, false, false]],
    ['server settings, backups, restore', 'server:admin', undefined, [true, false, false, false]],
    ['export all data', 'data:export', undefined, [true, true, false, false]],
  ];
  for (const [name, action, resource, expected] of rows) {
    it(name, () => {
      all.forEach((u, i) => {
        expect(authorize(u, action, resource), `${u.role} ${action}`).toBe(expected[i]);
      });
    });
  }

  it('covers every action in the table', () => {
    const covered = new Set(rows.map((r) => r[1]));
    for (const a of ACTIONS) if (a !== 'item:view') expect(covered.has(a), a).toBe(true);
  });

  it('sensitive documents: only if granted', () => {
    for (const role of ['adult', 'member', 'viewer'] as const) {
      expect(authorize(user(role, { canSeeSensitive: true }), 'sensitive:view')).toBe(true);
      expect(authorize(user(role), 'sensitive:view')).toBe(false);
    }
    const sensitiveDoc = household('someone-else', { sensitive: true });
    expect(canSeeItem(owner, sensitiveDoc)).toBe(true);
    expect(canSeeItem(adult, sensitiveDoc)).toBe(false);
    expect(canSeeItem(user('adult', { canSeeSensitive: true }), sensitiveDoc)).toBe(true);
    // The person who owns it always sees their own.
    expect(canSeeItem(user('viewer', { id: 'someone-else' }), sensitiveDoc)).toBe(true);
  });

  it('export scope: Owner everything visible, Adult household only, others none', () => {
    expect(exportScope(owner)).toBe('visible');
    expect(exportScope(adult)).toBe('household');
    expect(exportScope(member)).toBe('none');
    expect(exportScope(viewer)).toBe('none');
  });

  it('deactivated and invited users can do nothing', () => {
    for (const status of ['deactivated', 'invited'] as const) {
      for (const a of ACTIONS) {
        expect(authorize(user('owner', { status }), a, household('x'))).toBe(false);
      }
    }
  });
});

describe('visibility rules (doc 04 section 5)', () => {
  const priv: ItemResource = { ownerId: 'u-member', visibility: 'private' };
  it('private is hidden from everyone else, including the Owner', () => {
    expect(canSeeItem(member, priv)).toBe(true);
    expect(canSeeItem(owner, priv)).toBe(false);
    expect(canSeeItem(adult, priv)).toBe(false);
    expect(canSeeItem(viewer, priv)).toBe(false);
    expect(authorize(owner, 'item:edit', priv)).toBe(false);
    expect(authorize(owner, 'item:delete', priv)).toBe(false);
  });
  it('shared: owner plus listed people, with view or edit level', () => {
    const shared: ItemResource = {
      ownerId: 'u-member',
      visibility: 'shared',
      sharedWith: [
        { userId: 'u-adult', level: 'edit' },
        { userId: 'u-viewer', level: 'view' },
      ],
    };
    expect(canSeeItem(adult, shared)).toBe(true);
    expect(canSeeItem(viewer, shared)).toBe(true);
    expect(canSeeItem(owner, shared)).toBe(false);
    expect(authorize(adult, 'item:edit', shared)).toBe(true);
    expect(authorize(viewer, 'item:edit', shared)).toBe(false);
  });
  it('a demoted user keeps seeing their own private item', () => {
    const demoted = user('viewer', { id: 'u-member' });
    expect(canSeeItem(demoted, priv)).toBe(true);
    expect(authorize(demoted, 'item:edit', priv)).toBe(false);
  });
  it('an Adult can edit a household item but not a shared item with view-only access', () => {
    const sharedView: ItemResource = {
      ownerId: 'x',
      visibility: 'shared',
      sharedWith: [{ userId: 'u-adult', level: 'view' }],
    };
    expect(authorize(adult, 'item:edit', sharedView)).toBe(false);
    expect(authorize(adult, 'item:edit', household('x'))).toBe(true);
  });
});
