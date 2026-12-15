import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMe, usePeople } from '../lib/auth';
import { createItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { syncNow } from '../lib/store/sync';
import { EmptyState, fieldCls, Header, Page, PrimaryButton, SecondaryButton } from '../components/ui';
import { logOdometer, type Item, type Repeat } from '@iadult/shared';
import { localToday } from './Today';
import { AssigneePicker, RepeatPicker, VisibilitySheet, type AssignValue, type VisibilityValue } from '../components/Pickers';

function vehicleData(v: { year: string; plate: string; odometer: string }) {
  const today = localToday();
  let d: Record<string, unknown> = { ...(v.year.trim() ? { year: v.year.trim() } : {}), ...(v.plate.trim() ? { plate: v.plate.trim() } : {}) };
  if (v.odometer.trim() !== '' && Number.isFinite(+v.odometer)) d = logOdometer(d, +v.odometer, today, today);
  return d;
}

export function Add() {
  const [veh, setVeh] = useState({ year: '', plate: '', odometer: '' });
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const nav = useNavigate();
  const [title, setTitle] = useState('');
  const [type, setType] = useState('reminder');
  const [due, setDue] = useState('');
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [vis, setVis] = useState<VisibilityValue>({ visibility: 'household', sharedWith: [] });
  const [assign, setAssign] = useState<AssignValue>({ assigneeId: null, watcherIds: [], rotation: null });
  const [sheet, setSheet] = useState(false);
  if (me?.user.role === 'viewer') {
    return (
      <Page>
        <Header title="Add" />
        <EmptyState title="View-only access" text="You cannot add things." />
      </Page>
    );
  }
  const visLabel = vis.visibility === 'household' ? 'Household' : vis.visibility === 'private' ? 'Only me' : `${vis.sharedWith.length} chosen`;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    await createItem(user, { type, title: title.trim(), status: 'open', data: type === 'vehicle' ? (vehicleData(veh) as Item['data']) : due ? { dueDate: due, ...(repeat ? { repeat: { unit: repeat.unit, n: repeat.n } } : {}) } : {}, ...vis, ...assign });
    void syncNow();
    nav('/items');
  };
  return (
    <Page>
      <Header title="Add" subtitle="Saved on your phone first, then synced" />
      <form className="space-y-5" onSubmit={(e) => void save(e)}>
        <label className="block">
          <span className="mb-1 block font-medium">What is it?</span>
          <input className={fieldCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Kind</span>
          <select className={fieldCls} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="reminder">Reminder</option>
            <option value="chore">Chore</option>
            <option value="task">Task</option>
            <option value="vehicle">Vehicle</option>
          </select>
        </label>
        {type === 'vehicle' ? (
          <div className="grid grid-cols-3 gap-2">
            <input className={fieldCls} aria-label="Year" inputMode="numeric" placeholder="Year" value={veh.year} onChange={(e) => setVeh({ ...veh, year: e.target.value })} />
            <input className={fieldCls} aria-label="Plate" placeholder="Plate" value={veh.plate} onChange={(e) => setVeh({ ...veh, plate: e.target.value })} />
            <input className={fieldCls} aria-label="Odometer" inputMode="numeric" placeholder="Miles" value={veh.odometer} onChange={(e) => setVeh({ ...veh, odometer: e.target.value })} />
          </div>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block font-medium">Due date</span>
              <input className={fieldCls} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </label>
            {due && <RepeatPicker value={repeat} onChange={setRepeat} />}
          </>
        )}
        <SecondaryButton onClick={() => setSheet(true)}>Who can see: {visLabel}</SecondaryButton>
        <AssigneePicker value={assign} people={people} onChange={setAssign} />
        <PrimaryButton type="submit" disabled={!title.trim()}>Save</PrimaryButton>
      </form>
      {sheet && me && <VisibilitySheet value={vis} people={people} meId={me.user.id} onChange={setVis} onClose={() => setSheet(false)} />}
    </Page>
  );
}
