import { useMe } from '../auth';
import { deviceNode } from './db';
import type { LocalUser } from './writes';

/** The signed-in person, in the shape the local write functions need. Null until sign-in is known. */
export function useLocalUser(): LocalUser | null {
  const me = useMe().data;
  if (!me) return null;
  return { id: me.user.id, householdId: me.household.id, deviceNode: deviceNode() };
}
