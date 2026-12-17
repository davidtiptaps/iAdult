import { useState } from 'react';
import {
  addMaintenanceRule, completeService, editRule, editService, getVehicleSummary, historyOf, isYmd, logOdometer, MAINTENANCE_PRESETS, odometerOf,
  rulesOf, ruleDue, withDerived, type Item, type MaintenanceRule,
} from '@iadult/shared';
import { updateItem, type LocalUser } from '../lib/store/writes';
import { LinkedItems } from '../components/LinkedItems';
import { CustomFieldsCard } from '../components/CustomFieldsCard';
import { localToday } from './Today';
import { Card, Facts, fieldCls, Header, HeroCard, Page, PrimaryButton, ProgressBar, SecondaryButton, Sheet } from '../components/ui';
import { DeleteItemButton, DetailsEditor, type DetailField } from '../components/DetailsEditor';
import { shortDate } from './Items';

const FIELDS: DetailField[] = [
  { key: 'make', label: 'Make' },
  { key: 'model', label: 'Model' },
  { key: 'year', label: 'Year', inputMode: 'numeric' },
  { key: 'plate', label: 'Plate' },
  { key: 'insuranceRenewal', label: 'Insurance renews', type: 'date' },
];

const fmtDate = (ymd: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(`${ymd}T00:00:00Z`));

export function VehicleDetail({ item, user, canEdit }: { item: Item; user: LocalUser; canEdit: boolean }) {
  const today = localToday();
  const data = item.data;
  const summary = getVehicleSummary(data, today);
  const odo = odometerOf(data);
  const [odoInput, setOdoInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [doing, setDoing] = useState<MaintenanceRule | null>(null);
  const [form, setForm] = useState({ date: today, odometer: '', cost: '', notes: '' });
  const [editing, setEditing] = useState<{ kind: 'rule'; id: string; name: string } | { kind: 'service'; index: number; name: string } | null>(null);
  const [eform, setEform] = useState({ date: today, odometer: '', cost: '', notes: '' });
  const [editingCar, setEditingCar] = useState(false);
  const [other, setOther] = useState<{ name: string; months: string; miles: string } | null>(null);
  const save = (next: Record<string, unknown>) => void updateItem(user, item.id, { data: next as Item['data'] });
  const insurance = typeof data.insuranceRenewal === 'string' ? data.insuranceRenewal : '';
  const meta = [data.year, data.make, data.model, data.plate].filter(Boolean).join(' · ');

  return (
    <Page>
      <Header title={item.title} subtitle={meta || 'Vehicle'} back />
      {editingCar && <DetailsEditor item={item} user={user} fields={FIELDS} canEdit={canEdit} fix={(d) => withDerived(d, today)} />}
      {!editingCar && (<>
      <HeroCard className="space-y-2">
        <p className="text-sm opacity-80">Next service</p>
        {summary.next ? (
          <>
            <h2 className="text-xl font-bold">{summary.next.title}</h2>
            <p className="text-sm opacity-90">{summary.next.subtitle}</p>
            <ProgressBar value={summary.next.progress} label="Time to next service" />
          </>
        ) : (
          <p className="text-base">No maintenance set up yet. Add one below.</p>
        )}
      </HeroCard>
      <div className="space-y-3">
        <Card className="space-y-2">
          <p className="text-sm text-ink-2">Odometer</p>
          <p className="text-xl font-bold">{odo != null ? `${odo.toLocaleString('en-US')} mi` : '—'}</p>
          {canEdit && (
            <div className="flex gap-2">
              <input className={fieldCls} inputMode="numeric" aria-label="New odometer reading" placeholder="Log miles" value={odoInput} onChange={(e) => setOdoInput(e.target.value)} />
              <button
                type="button"
                className="shrink-0 rounded-full bg-accent px-4 text-sm font-semibold text-on-accent disabled:opacity-50"
                disabled={!odoInput || !Number.isFinite(+odoInput)}
                onClick={() => {
                  save(logOdometer(data, +odoInput, today, today));
                  setOdoInput('');
                }}
              >
                Log
              </button>
            </div>
          )}
        </Card>
        <Card>
          <Facts rows={[['Insurance renews', insurance ? shortDate(insurance) : 'Not set']]} />
        </Card>
      </div>
      </>)}

      <Card className="space-y-3">
        <h2 className="text-base font-semibold">Maintenance</h2>
        {rulesOf(data).length === 0 && <p className="text-sm text-ink-2">Nothing yet.</p>}
        {rulesOf(data).map((r) => {
          const due = ruleDue(r, data, today);
          return (
            <div key={r.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{r.name}</p>
                <p className="text-sm text-ink-2">
                  {due ? `Next ${fmtDate(due.dueDate)}${due.milesLeft != null ? ` · ${due.milesLeft.toLocaleString('en-US')} mi left` : ''}` : 'No schedule'}
                </p>
              </div>
              {canEdit && (
                <div className="flex shrink-0 gap-2">
                {editingCar ? (
                <button
                  type="button"
                  className="rounded-full border border-line px-4 py-2 text-sm font-semibold"
                  aria-label={`Edit ${r.name}`}
                  onClick={() => {
                    setEditing({ kind: 'rule', id: r.id, name: r.name });
                    setEform({ date: r.lastDate, odometer: r.lastOdometer != null ? String(r.lastOdometer) : '', cost: '', notes: '' });
                  }}
                >
                  Edit
                </button>
                ) : (
                <button
                  type="button"
                  className="rounded-full border border-line px-4 py-2 text-sm font-semibold"
                  onClick={() => {
                    setDoing(r);
                    setForm({ date: today, odometer: odo != null ? String(odo) : '', cost: '', notes: '' });
                  }}
                >
                  Done
                </button>
                )}
                </div>
              )}
            </div>
          );
        })}
        {canEdit && <SecondaryButton onClick={() => setAdding(true)}>+ Add maintenance</SecondaryButton>}
      </Card>

      {historyOf(data).length > 0 && (
        <Card className="space-y-2">
          <h2 className="text-base font-semibold">Service history</h2>
          {historyOf(data).slice(0, 10).map((h, i) => (
            <p
              key={i}
              className={`text-sm ${canEdit && editingCar ? 'cursor-pointer' : ''}`}
              {...(canEdit && editingCar
                ? {
                    role: 'button',
                    tabIndex: 0,
                    'aria-label': `Edit ${h.name} service`,
                    onClick: () => {
                      setEditing({ kind: 'service', index: i, name: h.name });
                      setEform({ date: h.date, odometer: h.odometer != null ? String(h.odometer) : '', cost: h.cost != null ? String(h.cost) : '', notes: h.notes ?? '' });
                    },
                  }
                : {})}
            >
              <span className="font-medium">{h.name}</span> · {isYmd(h.date) ? fmtDate(h.date) : h.date}
              {h.odometer != null ? ` · ${h.odometer.toLocaleString('en-US')} mi` : ''}
              {h.cost != null ? ` · $${h.cost}` : ''}
            </p>
          ))}
        </Card>
      )}

      {!editingCar && <LinkedItems thingId={item.id} user={user} canEdit={canEdit} />}
      <CustomFieldsCard item={item} user={user} canEdit={canEdit} readOnly={!editingCar} />
      {editingCar ? (
        <>
          <PrimaryButton onClick={() => setEditingCar(false)}>Done editing</PrimaryButton>
          <DeleteItemButton item={item} user={user} after="/things" />
        </>
      ) : (
        canEdit && <SecondaryButton onClick={() => setEditingCar(true)}>Edit</SecondaryButton>
      )}

      <Sheet open={adding} title="Add maintenance" onClose={() => { setAdding(false); setOther(null); }}>
        {other ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const months = Number(other.months);
              const miles = Number(other.miles);
              if (!other.name.trim()) return;
              save(addMaintenanceRule(data, {
                name: other.name.trim(),
                ...(other.months.trim() && months > 0 ? { everyMonths: Math.round(months) } : {}),
                ...(other.miles.trim() && miles > 0 ? { everyMiles: Math.round(miles) } : {}),
              }, today, crypto.randomUUID()));
              setOther(null);
              setAdding(false);
            }}
          >
            <label className="block">
              <span className="mb-1 block font-medium">What is it?</span>
              <input className={fieldCls} autoFocus placeholder="e.g. Brake fluid" value={other.name} onChange={(e) => setOther({ ...other, name: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm text-ink-2">Every (months)</span>
                <input className={fieldCls} inputMode="numeric" placeholder="e.g. 12" value={other.months} onChange={(e) => setOther({ ...other, months: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-ink-2">Every (miles)</span>
                <input className={fieldCls} inputMode="numeric" placeholder="Optional" value={other.miles} onChange={(e) => setOther({ ...other, miles: e.target.value })} />
              </label>
            </div>
            <PrimaryButton type="submit" disabled={!other.name.trim()}>Add</PrimaryButton>
          </form>
        ) : (
        <div className="space-y-2">
          {Object.entries(MAINTENANCE_PRESETS).map(([k, t]) => (
            <SecondaryButton
              key={k}
              onClick={() => {
                save(addMaintenanceRule(data, t, today, crypto.randomUUID()));
                setAdding(false);
              }}
            >
              {t.name}
            </SecondaryButton>
          ))}
          <SecondaryButton onClick={() => setOther({ name: '', months: '', miles: '' })}>Other…</SecondaryButton>
        </div>
        )}
      </Sheet>

      <Sheet open={!!editing} title={editing ? (editing.kind === 'rule' ? `Edit ${editing.name}` : `Edit ${editing.name} service`) : ''} onClose={() => setEditing(null)}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editing || !isYmd(eform.date)) return;
            const num = (v: string) => (v.trim() !== '' && Number.isFinite(+v) ? +v : undefined);
            if (editing.kind === 'rule') save(editRule(data, editing.id, { lastDate: eform.date, lastOdometer: num(eform.odometer) }, today));
            else save(editService(data, editing.index, { date: eform.date, odometer: num(eform.odometer), cost: num(eform.cost), notes: eform.notes.trim() || undefined }, today));
            setEditing(null);
          }}
        >
          <label className="block text-sm text-ink-2">{editing?.kind === 'rule' ? 'Last done' : 'Date'}</label>
          <input className={fieldCls} type="date" aria-label="Date" value={eform.date} onChange={(e) => setEform({ ...eform, date: e.target.value })} />
          <input className={fieldCls} inputMode="numeric" aria-label="Odometer" placeholder="Odometer (mi)" value={eform.odometer} onChange={(e) => setEform({ ...eform, odometer: e.target.value })} />
          {editing?.kind === 'service' && (
            <>
              <input className={fieldCls} inputMode="decimal" aria-label="Cost" placeholder="Cost ($)" value={eform.cost} onChange={(e) => setEform({ ...eform, cost: e.target.value })} />
              <input className={fieldCls} aria-label="Notes" placeholder="Notes" value={eform.notes} onChange={(e) => setEform({ ...eform, notes: e.target.value })} />
            </>
          )}
          <PrimaryButton type="submit">Save</PrimaryButton>
        </form>
      </Sheet>

      <Sheet open={!!doing} title={doing ? `${doing.name} done` : ''} onClose={() => setDoing(null)}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!doing || !isYmd(form.date)) return;
            const num = (v: string) => (v.trim() !== '' && Number.isFinite(+v) ? +v : undefined);
            save(completeService(data, doing.id, { date: form.date, odometer: num(form.odometer), cost: num(form.cost), notes: form.notes.trim() || undefined }, today));
            setDoing(null);
          }}
        >
          <input className={fieldCls} type="date" aria-label="Date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <input className={fieldCls} inputMode="numeric" aria-label="Odometer" placeholder="Odometer (mi)" value={form.odometer} onChange={(e) => setForm({ ...form, odometer: e.target.value })} />
          <input className={fieldCls} inputMode="decimal" aria-label="Cost" placeholder="Cost ($)" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
          <input className={fieldCls} aria-label="Notes" placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <PrimaryButton type="submit">Save</PrimaryButton>
        </form>
      </Sheet>
    </Page>
  );
}
