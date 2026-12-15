import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { getVehicleSummary } from '@iadult/shared';
import { useMe } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { useLocalUser } from '../lib/store/localUser';
import { Card, EmptyState, Header, IconButton, ListRow, Page, PrimaryButton, Sheet } from '../components/ui';
import { ThingForm } from '../components/ThingForm';
import { localToday } from './Today';

/** Cars and other things (appliances, electronics...) in one list. */
export function Things() {
  const nav = useNavigate();
  const me = useMe().data;
  const user = useLocalUser();
  const cars = useItems('vehicle');
  const assets = useItems('asset');
  const [adding, setAdding] = useState(false);
  const canAdd = !!user && me?.user.role !== 'viewer';
  const today = localToday();
  const loaded = cars && assets;
  const rows = [...(cars ?? []), ...(assets ?? [])];
  return (
    <Page>
      <Header title="Things" subtitle="Cars, appliances and more" back action={canAdd ? <IconButton icon={Plus} label="Add thing" onClick={() => setAdding(true)} /> : undefined} />
      {loaded && !rows.length && (
        <EmptyState title="Nothing added yet" text="Add a car or an appliance, then attach reminders and documents to it." action={canAdd ? <PrimaryButton onClick={() => setAdding(true)}>Add car or thing</PrimaryButton> : undefined} />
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
      <Sheet open={adding} title="Add car or thing" onClose={() => setAdding(false)}>
        {user && <ThingForm user={user} onSaved={(i) => { setAdding(false); nav(`/item/${i.id}`); }} />}
      </Sheet>
    </Page>
  );
}
