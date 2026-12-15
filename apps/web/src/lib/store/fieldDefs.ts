import { useLiveQuery } from 'dexie-react-hooks';
import { FIELD_DEF_TYPE, FIELD_TEMPLATE_TYPE, listFieldDefs, readTemplate, type CustomFieldDef } from '@iadult/shared';
import { store } from './db';

/** Active custom field definitions for one kind of item, in order. */
export function useFieldDefs(entityType: string): CustomFieldDef[] {
  return useLiveQuery(async () => listFieldDefs((await store().items.toArray()).filter((i) => i.type === FIELD_DEF_TYPE), entityType), [entityType], []);
}

/** Saved field templates, newest last. */
export function useFieldTemplates() {
  return useLiveQuery(async () => (await store().items.toArray()).filter((i) => i.type === FIELD_TEMPLATE_TYPE).map(readTemplate).filter((t) => !!t), [], []) as NonNullable<ReturnType<typeof readTemplate>>[];
}
