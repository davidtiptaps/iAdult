import type { Item } from '@iadult/shared';
import type { LocalUser } from '../lib/store/writes';
import { Card, Header, Page } from '../components/ui';
import { LinkedItems } from '../components/LinkedItems';
import { CustomFieldsCard } from '../components/CustomFieldsCard';

const ROWS: Array<[string, string]> = [['brand', 'Brand'], ['model', 'Model'], ['serial', 'Serial number'], ['purchaseDate', 'Bought on'], ['warrantyEnd', 'Warranty ends'], ['notes', 'Notes']];

export function ThingDetail({ item, user, canEdit }: { item: Item; user: LocalUser; canEdit: boolean }) {
  const d = item.data;
  return (
    <Page>
      <Header title={item.title} subtitle={typeof d.kind === 'string' ? d.kind : 'Thing'} back />
      <Card>
        <dl className="space-y-2">
          {ROWS.filter(([k]) => typeof d[k] === 'string' && d[k]).map(([k, l]) => (
            <div key={k} className="flex justify-between gap-4"><dt className="text-ink-2">{l}</dt><dd className="text-right font-medium">{String(d[k])}</dd></div>
          ))}
        </dl>
      </Card>
      <LinkedItems thingId={item.id} user={user} canEdit={canEdit} />
      <CustomFieldsCard item={item} user={user} canEdit={canEdit} />
    </Page>
  );
}
