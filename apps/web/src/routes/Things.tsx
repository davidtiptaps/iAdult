import { useNavigate } from 'react-router-dom';
import { getVehicleSummary } from '@iadult/shared';
import { useItems } from '../lib/store/hooks';
import { Card, EmptyState, Header, ListRow, Page } from '../components/ui';
import { localToday } from './Today';

/** Cars and other things (appliances, electronics...) in one list. Adding is done from the orange +. */
export function Things() {
  const nav = useNavigate();
  const cars = useItems('vehicle');
  const assets = useItems('asset');
  const today = localToday();
  const loaded = cars && assets;
  const rows = [...(cars ?? []), ...(assets ?? [])];
  return (
    <Page>
      <Header title="Cars & things" subtitle="Cars, appliances and more" back />
      {loaded && !rows.length && (
        <EmptyState title="Nothing added yet" text="Tap the orange plus to add a car or an appliance, then attach reminders and documents to it." />
      )}
      {!!rows.length && (
        <Card>
          <ul>
            {rows.map((v) => (
              <ListRow
                key={v.id}
                title={v.title}
                subtitle={v.type === 'vehicle'
                  ? [v.data.year, v.data.make, v.data.model, v.data.plate].filter(Boolean).join(' · ') || getVehicleSummary(v.data, today).next?.subtitle || 'Car'
                  : [v.data.kind, v.data.brand, v.data.model].filter(Boolean).join(' · ') || 'Thing'}
                onClick={() => nav(`/item/${v.id}`)}
              />
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
