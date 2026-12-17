import { useState } from 'react';
import { THING_KINDS, type Item } from '@iadult/shared';
import type { LocalUser } from '../lib/store/writes';
import { Card, Facts, Header, Page, PrimaryButton, SecondaryButton } from '../components/ui';
import { LinkedItems } from '../components/LinkedItems';
import { CustomFieldsCard } from '../components/CustomFieldsCard';
import { DeleteItemButton, DetailsEditor, type DetailField } from '../components/DetailsEditor';
import { shortDate } from './Items';

const ROWS: Array<[string, string]> = [['brand', 'Brand'], ['model', 'Model'], ['serial', 'Serial number'], ['purchaseDate', 'Bought on'], ['warrantyEnd', 'Warranty ends']];
const DATES = new Set(['purchaseDate', 'warrantyEnd']);

const FIELDS: DetailField[] = [
  { key: 'kind', label: 'What is it?', type: 'select', options: THING_KINDS },
  { key: 'brand', label: 'Brand' },
  { key: 'model', label: 'Model' },
  { key: 'serial', label: 'Serial number' },
  { key: 'purchaseDate', label: 'Bought on', type: 'date' },
  { key: 'warrantyEnd', label: 'Warranty ends', type: 'date' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];

/** The warranty end doubles as the due date, so Today and the digest pick it up. */
const withWarrantyDue = (d: Record<string, unknown>) => {
  const { dueDate: _old, ...rest } = d;
  void _old;
  return typeof d.warrantyEnd === 'string' && d.warrantyEnd ? { ...rest, dueDate: d.warrantyEnd } : rest;
};

export function ThingDetail({ item, user, canEdit }: { item: Item; user: LocalUser; canEdit: boolean }) {
  const d = item.data;
  const [editing, setEditing] = useState(false);
  const kind = typeof d.kind === 'string' ? d.kind : 'Thing';
  if (editing) {
    return (
      <Page>
        <Header title={item.title} subtitle={kind} back />
        <DetailsEditor item={item} user={user} fields={FIELDS} canEdit={canEdit} fix={withWarrantyDue} />
        <CustomFieldsCard item={item} user={user} canEdit={canEdit} />
        <PrimaryButton onClick={() => setEditing(false)}>Done editing</PrimaryButton>
        <DeleteItemButton item={item} user={user} after="/things" />
      </Page>
    );
  }
  const rows: Array<[string, string]> = ROWS.map(([k, l]) => [l, typeof d[k] === 'string' ? (DATES.has(k) ? shortDate(d[k] as string) : (d[k] as string)) : '']);
  const notes = typeof d.notes === 'string' ? d.notes : '';
  return (
    <Page>
      <Header title={item.title} subtitle={kind} back />
      <Card className="space-y-3">
        <Facts rows={rows} />
        {notes && <p className="whitespace-pre-wrap">{notes}</p>}
        {!rows.some(([, v]) => v) && !notes && <p className="text-sm text-ink-2">No details yet.</p>}
      </Card>
      <LinkedItems thingId={item.id} user={user} canEdit={canEdit} />
      <CustomFieldsCard item={item} user={user} canEdit={canEdit} readOnly />
      {canEdit && <SecondaryButton onClick={() => setEditing(true)}>Edit</SecondaryButton>}
    </Page>
  );
}
