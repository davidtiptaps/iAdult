import { useState, type FormEvent } from 'react';
import { newVehicleData, type Item } from '@iadult/shared';
import { createItem, type LocalUser } from '../lib/store/writes';
import { fieldCls, PrimaryButton } from './ui';
import { localToday } from '../routes/Today';

/** Name, make/model, year, plate, odometer and insurance date for a new vehicle. */
export function VehicleForm({ user, onSaved }: { user: LocalUser; onSaved: (v: Item) => void }) {
  const [f, setF] = useState({ name: '', make: '', model: '', year: '', plate: '', odometer: '', insuranceRenewal: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const title = f.name.trim() || [f.make, f.model].map((s) => s.trim()).filter(Boolean).join(' ');
    if (!title) return;
    const v = await createItem(user, { type: 'vehicle', title, status: 'open', data: newVehicleData(f, localToday()) as Item['data'], visibility: 'household', sharedWith: [] });
    onSaved(v);
  };
  const ok = !!(f.name.trim() || f.make.trim() || f.model.trim());
  return (
    <form className="space-y-3" onSubmit={(e) => void submit(e)}>
      <label className="block"><span className="mb-1 block font-medium">Name</span>
        <input className={fieldCls} placeholder="e.g. Mom's Civic" value={f.name} onChange={set('name')} /></label>
      <div className="grid grid-cols-2 gap-3">
        <input className={fieldCls} aria-label="Make" placeholder="Make" value={f.make} onChange={set('make')} />
        <input className={fieldCls} aria-label="Model" placeholder="Model" value={f.model} onChange={set('model')} />
        <input className={fieldCls} aria-label="Year" inputMode="numeric" placeholder="Year" value={f.year} onChange={set('year')} />
        <input className={fieldCls} aria-label="Plate" placeholder="Plate" value={f.plate} onChange={set('plate')} />
      </div>
      <input className={fieldCls} aria-label="Odometer" inputMode="numeric" placeholder="Miles now" value={f.odometer} onChange={set('odometer')} />
      <label className="block"><span className="mb-1 block font-medium">Insurance renews</span>
        <input className={fieldCls} type="date" value={f.insuranceRenewal} onChange={set('insuranceRenewal')} /></label>
      <PrimaryButton type="submit" disabled={!ok}>Save vehicle</PrimaryButton>
    </form>
  );
}
