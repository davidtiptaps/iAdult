/** The one place that decides who may do what (doc 04 sections 4 and 5). Pure: no database access. */

export const ROLES = ['owner', 'adult', 'member', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export type Visibility = 'household' | 'private' | 'shared';

export interface Actor {
  id: string;
  role: Role;
  status: 'active' | 'invited' | 'deactivated';
  /** Owner-granted access to sensitive documents (the Owner always has it). */
  canSeeSensitive: boolean;
}

export interface ItemResource {
  ownerId: string;
  visibility: Visibility;
  sensitive?: boolean;
  assigneeId?: string | null;
  /** Only used when visibility is "shared". */
  sharedWith?: ReadonlyArray<{ userId: string; level: 'view' | 'edit' }>;
}

export const ACTIONS = [
  'item:view',
  'item:create',
  'item:edit',
  'item:delete',
  'item:complete',
  'item:markPrivate',
  'document:upload',
  'field:create',
  'user:manage',
  'sensitive:view',
  'server:admin',
  'data:export',
] as const;
export type Action = (typeof ACTIONS)[number];

const isActive = (u: Actor) => u.status === 'active';

/** Can this user see the item at all? Private means private even from Owners. */
export function canSeeItem(user: Actor, item: ItemResource): boolean {
  if (!isActive(user)) return false;
  const mine = item.ownerId === user.id;
  let visible: boolean;
  if (item.visibility === 'household') visible = true;
  else if (item.visibility === 'private') visible = mine;
  else visible = mine || (item.sharedWith ?? []).some((a) => a.userId === user.id);
  if (!visible) return false;
  if (item.sensitive && !mine) return canSeeSensitive(user);
  return true;
}

export function canSeeSensitive(user: Actor): boolean {
  return isActive(user) && (user.role === 'owner' || user.canSeeSensitive);
}

/** Edit rights on an item the user can already see. */
function canEditItem(user: Actor, item: ItemResource): boolean {
  if (!canSeeItem(user, item)) return false;
  if (user.role === 'viewer') return false;
  const mine = item.ownerId === user.id;
  if (user.role === 'member') return mine || item.assigneeId === user.id;
  // owner and adult
  if (mine || item.visibility === 'household') return true;
  return (item.sharedWith ?? []).some((a) => a.userId === user.id && a.level === 'edit');
}

export function authorize(user: Actor, action: Action, resource?: ItemResource): boolean {
  if (!isActive(user)) return false;
  const r = user.role;
  switch (action) {
    case 'item:view':
      return resource ? canSeeItem(user, resource) : true;
    case 'item:create':
    case 'document:upload':
    case 'item:markPrivate':
      return r !== 'viewer';
    case 'item:edit':
      return resource ? canEditItem(user, resource) : r !== 'viewer';
    case 'item:delete':
      if (!resource) return r === 'owner' || r === 'adult';
      if (!canSeeItem(user, resource)) return false;
      if (r === 'member') return resource.ownerId === user.id;
      return canEditItem(user, resource);
    case 'item:complete':
      if (r === 'viewer') return false;
      if (!resource) return true;
      if (!canSeeItem(user, resource)) return false;
      if (r === 'member') return resource.assigneeId === user.id;
      return true;
    case 'field:create':
      return r === 'owner' || r === 'adult';
    case 'user:manage':
    case 'server:admin':
      return r === 'owner';
    case 'sensitive:view':
      return canSeeSensitive(user);
    case 'data:export':
      return r === 'owner' || r === 'adult';
  }
}

/** What an export may contain: Owner everything they can see, Adult household items only. */
export function exportScope(user: Actor): 'visible' | 'household' | 'none' {
  if (!isActive(user)) return 'none';
  return user.role === 'owner' ? 'visible' : user.role === 'adult' ? 'household' : 'none';
}
