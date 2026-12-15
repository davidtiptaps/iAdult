import { useState, type FormEvent } from 'react';
import { newThingData, THING_KINDS, type Item } from '@iadult/shared';
import { createItem, type LocalUser } from '../lib/store/writes';
import { fieldCls, PrimaryButton } from './ui';
import { VehicleForm } from './VehicleForm';

/** Pick what it is (Car, Appliance, ...) then fill in its details. Cars become vehicles; the rest become `asset` items. */
export function ThingForm({ user, onSaved }: { user: LocalUser; onSaved: (i: Item) => void }) {
  const [kind, setKind] = useState<string>('Car');
  const [f, setF] = useState({ name: '', brand: '', model: '', serial: '', purchaseDate: '', warrantyEnd: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    const i = await createItem(user, { type: 'asset', title: f.name.trim(), status: 'open', data: newThingData({ kind, ...f }) as Item['data'], visibility: 'household', sharedWith: [] });
    onSaved(i);
  };
  return (
    <div className="space-y-3">
      <label className="block"><span className="mb-1 block font-medium">What is it?</span>
        <select className={fieldCls} value={kind} onChange={(e) => setKind(e.target.value)}>
          {['Car', ...THING_KINDS].map((k) => <option key={k}>{k}</option>)}
        </select></label>
      {kind === 'Car' ? <VehicleForm user={user} onSaved={onSaved} /> : (
        <form className="space-y-3" onSubmit={(e) => void submit(e)}>
          <input className={fieldCls} aria-label="Name" placeholder="Name, e.g. Washing machine" value={f.name} onChange={set('name')} />
          <div className="grid grid-cols-2 gap-3">
            <input className={fieldCls} aria-label="Brand" placeholder="Brand" value={f.brand} onChange={set('brand')} />
            <input className={fieldCls} aria-label="Model" placeholder="Model" value={f.model} onChange={set('model')} />
          </div>
          <input className={fieldCls} aria-label="Serial number" placeholder="Serial number" value={f.serial} onChange={set('serial')} />
          <label className="block"><span className="mb-1 block font-medium">Bought on</span>
            <input className={fieldCls} type="date" value={f.purchaseDate} onChange={set('purchaseDate')} /></label>
          <label className="block"><span className="mb-1 block font-medium">Warranty ends</span>
            <input className={fieldCls} type="date" value={f.warrantyEnd} onChange={set('warrantyEnd')} /></label>
          <PrimaryButton type="submit" disabled={!f.name.trim()}>Save</PrimaryButton>
        </form>
      )}
    </div>
  );
}
