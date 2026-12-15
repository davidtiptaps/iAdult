export type Role = 'owner' | 'adult' | 'member' | 'viewer';
export type Visibility = 'household' | 'private' | 'shared';

export interface Person {
  id: string;
  name: string;
  initials: string;
  color: string;
  role: Role;
  status: string;
  lastSeenAt: string | null;
  canSeeSensitive?: boolean;
}
export interface Household {
  id: string;
  name: string;
  timezone: string | null;
  units: 'km' | 'miles';
  currency: string;
}
export interface Prefs {
  quietHoursStart: string;
  quietHoursEnd: string;
  digestTime: string;
  categories: Record<string, boolean>;
}
export interface Me {
  user: Person & { locale: string; timezone: string | null; hasPin: boolean; appLockMinutes: number };
  household: Household;
  prefs: Prefs;
  deviceId: string;
  unreadNotifications: number;
}
export interface ItemDto {
  id: string;
  type: string;
  title: string;
  status: string | null;
  ownerId: string;
  visibility: Visibility;
  sensitive: boolean;
  assigneeId: string | null;
  watcherIds: string[];
  rotation: { userIds: string[] } | null;
  sharedWith: Array<{ userId: string; level: 'view' | 'edit' }>;
  editedBy: string | null;
  data: Record<string, unknown>;
  updatedAt: string;
}
export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  adult: 'Adult',
  member: 'Member',
  viewer: 'Viewer',
};
export const AVATAR_COLORS = ['#4f46e5', '#0d9488', '#dc2626', '#d97706', '#7c3aed', '#db2777', '#2563eb', '#16a34a'];
