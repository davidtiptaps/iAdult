import { useLiveQuery } from 'dexie-react-hooks';
import { FIELD_DEF_TYPE, listFieldDefs, type CustomFieldDef } from '@iadult/shared';
import { store } from './db';

/** Active custom field definitions for one kind of item, in order. */
export function useFieldDefs(entityType: string): CustomFieldDef[] {
  return useLiveQuery(async () => listFieldDefs((await store().items.toArray()).filter((i) => i.type === FIELD_DEF_TYPE), entityType), [entityType], []);
}
