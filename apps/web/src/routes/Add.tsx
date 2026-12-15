import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, FileText, Home, Car, Receipt, StickyNote, ListChecks } from 'lucide-react';
import { useMe, usePeople } from '../lib/auth';
import { createDocument, createItem, updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { useItems } from '../lib/store/hooks';
import { syncNow } from '../lib/store/sync';
import { fieldCls, PrimaryButton, SecondaryButton, Sheet } from '../components/ui';
import {
  addMaintenanceRule, CHECKLIST_TEMPLATES, cloneChecklistTemplate, completeService, logOdometer, MAINTENANCE_PRESETS, QUICK_LABELS, quickItem,
  rulesOf, suggestDefaults, type Item, type QuickType, type Repeat,
} from '@iadult/shared';
import { localToday } from './Today';
import { prepareUpload } from '../lib/imaging';
import { AssigneePicker, RepeatPicker, VisibilitySheet, type AssignValue, type VisibilityValue } from '../components/Pickers';

const ICONS = { reminder: Bell, document: FileText, chore: Home, vehiclelog: Car, bill: Receipt, note: StickyNote, template: ListChecks } as const;
const OPTIONS = (Object.keys(ICONS) as QuickType[]).map((value) => ({ value, label: QUICK_LABELS[value], icon: ICONS[value] }));

export function Add() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const nav = useNavigate();
  const vehicles = useItems('vehicle') ?? [];
  const today = localToday();
  const [kind, setKind] = useState<QuickType | null>(null);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [more, setMore] = useState(false);
  const [vis, setVis] = useState<VisibilityValue>({ visibility: 'household', sharedWith: [] });
  const [assign, setAssign] = useState<AssignValue>({ assigneeId: null, watcherIds: [], rotation: null });
  const [visSheet, setVisSheet] = useState(false);
  const [vehicleId, setVehicleId] = useState('');
  const [odo, setOdo] = useState('');
  const [service, setService] = useState('');
  const [newVeh, setNewVeh] = useState('');
  const suggestion = useMemo(() => (kind ? suggestDefaults(kind, { title, today }) : null), [kind, title, today]);
  const close = () => nav(-1);
  const cam = useRef<HTMLInputElement>(null);
  const takePhoto = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f || !user) return;
    const up = await prepareUpload(f);
    const doc = await createDocument(user, { title: `Photo ${today}`, category: 'Other', sensitive: false, visibility: 'household', files: [up] });
    done(`/item/${doc.id}`);
  };

  const pick = (k: QuickType) => {
    if (k === 'document') return nav('/docs/new', { replace: true });
    setKind(k);
    const d = suggestDefaults(k, { today });
    setDue(d.dueDate ?? '');
    setRepeat(d.repeat);
  };
  const applySuggestion = () => {
    if (!suggestion) return;
    setRepeat(suggestion.repeat);
    if (!due) setDue(suggestion.dueDate ?? today);
  };
  const done = (to = '/items') => {
    void syncNow();
    nav(to, { replace: true });
  };

  if (me?.user.role === 'viewer') {
    return (
      <Sheet open title="Add" onClose={close}>
        <p>You have view-only access, so you cannot add things.</p>
      </Sheet>
    );
  }
  const visLabel = vis.visibility === 'household' ? 'Household' : vis.visibility === 'private' ? 'Only me' : `${vis.sharedWith.length} chosen`;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !kind) return;
    if (kind === 'vehiclelog') {
      let v: Item | undefined = vehicles.find((x) => x.id === vehicleId);
      if (!v) {
        if (!newVeh.trim()) return;
        v = await createItem(user, { type: 'vehicle', title: newVeh.trim(), status: 'open', data: {}, ...vis });
      }
      let data: Record<string, unknown> = { ...v.data };
      if (odo.trim() !== '' && Number.isFinite(+odo)) data = logOdometer(data, +odo, today, today);
      if (service && MAINTENANCE_PRESETS[service]) {
        const tpl = MAINTENANCE_PRESETS[service]!;
        let rule = rulesOf(data).find((r) => r.name === tpl.name);
        if (!rule) {
          data = addMaintenanceRule(data, tpl, today, crypto.randomUUID());
          rule = rulesOf(data).find((r) => r.name === tpl.name);
        }
        if (rule) data = completeService(data, rule.id, { date: today, ...(odo.trim() !== '' && Number.isFinite(+odo) ? { odometer: +odo } : {}) }, today);
      }
      await updateItem(user, v.id, { data: data as Item['data'] });
      return done(`/item/${v.id}`);
    }
    if (kind === 'template' || kind === 'document') return;
    if (!title.trim()) return;
    const q = quickItem(kind, { title, dueDate: due, repeat, amount: amount.trim() === '' ? null : +amount, notes });
    await createItem(user, { type: q.type, title: q.title, status: 'open', data: q.data as Item['data'], ...vis, ...assign });
    done();
  };

  const fromTemplate = async (id: string) => {
    if (!user) return;
    const t = cloneChecklistTemplate(id, () => crypto.randomUUID());
    if (!t) return;
    await createItem(user, { type: 'chore', title: t.title, status: 'open', data: t.data as Item['data'], ...vis });
    done('/chores');
  };

  const heading = kind ? QUICK_LABELS[kind] : 'Add';
  return (
    <>
      <Sheet open title={heading} onClose={close}>
        {!kind && (
          <ul aria-label="What are you adding?" className="grid grid-cols-2 gap-3">
            {OPTIONS.map(({ value: v, label: l, icon: Icon }) => (
              <li key={v} className={v === 'template' ? 'col-span-2' : ''}>
                <button type="button" onClick={() => pick(v)} className="flex min-h-14 w-full items-center gap-3 whitespace-nowrap rounded-card bg-card p-4 text-left font-semibold text-ink shadow-card">
                  <Icon size={22} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  {l}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!kind && (
          <div className="mt-4 pb-2">
            <SecondaryButton onClick={() => cam.current?.click()}>Take a photo</SecondaryButton>
            <input ref={cam} type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo from the sheet" onChange={(e) => void takePhoto(e.target.files)} />
          </div>
        )}
        {kind === 'template' && (
          <ul className="space-y-2">
            {Object.entries(CHECKLIST_TEMPLATES).map(([id, t]) => (
              <li key={id}>
                <SecondaryButton onClick={() => void fromTemplate(id)}>{t.name} ({t.steps.length} steps)</SecondaryButton>
              </li>
            ))}
          </ul>
        )}
        {kind && kind !== 'template' && (
          <form className="space-y-4" onSubmit={(e) => void save(e)}>
            {kind === 'vehiclelog' ? (
              <>
                <label className="block">
                  <span className="mb-1 block font-medium">Vehicle</span>
                  <select className={fieldCls} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                    <option value="">New vehicle…</option>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
                  </select>
                </label>
                {!vehicleId && <input className={fieldCls} aria-label="Vehicle name" placeholder="Vehicle name" value={newVeh} onChange={(e) => setNewVeh(e.target.value)} />}
                <input className={fieldCls} aria-label="Odometer" inputMode="numeric" placeholder="Miles now" value={odo} onChange={(e) => setOdo(e.target.value)} />
                <label className="block">
                  <span className="mb-1 block font-medium">Service done</span>
                  <select className={fieldCls} value={service} onChange={(e) => setService(e.target.value)}>
                    <option value="">None</option>
                    {Object.entries(MAINTENANCE_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="block">
                  <span className="mb-1 block font-medium">What is it?</span>
                  <input className={fieldCls} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                {kind === 'bill' && <input className={fieldCls} aria-label="Amount" inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />}
                {kind !== 'note' && (
                  <label className="block">
                    <span className="mb-1 block font-medium">Due date</span>
                    <input className={fieldCls} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
                  </label>
                )}
                {suggestion && (suggestion.repeat || suggestion.everyMiles) && title.trim() && (
                  <SecondaryButton onClick={applySuggestion}>
                    Suggested: every {suggestion.repeat ? `${suggestion.repeat.n} ${suggestion.repeat.unit}` : ''}
                    {suggestion.everyMiles ? ` or ${suggestion.everyMiles.toLocaleString()} mi` : ''}
                  </SecondaryButton>
                )}
                <SecondaryButton onClick={() => setMore(!more)}>{more ? 'Fewer details' : 'More details'}</SecondaryButton>
                {more && (
                  <div className="space-y-4">
                    {kind !== 'note' && due && <RepeatPicker value={repeat} onChange={setRepeat} />}
                    <label className="block">
                      <span className="mb-1 block font-medium">Notes</span>
                      <textarea className={fieldCls} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    </label>
                    <SecondaryButton onClick={() => setVisSheet(true)}>Who can see: {visLabel}</SecondaryButton>
                    <AssigneePicker value={assign} people={people} onChange={setAssign} />
                  </div>
                )}
              </>
            )}
            <PrimaryButton type="submit" disabled={kind === 'vehiclelog' ? !vehicleId && !newVeh.trim() : !title.trim()}>Save</PrimaryButton>
          </form>
        )}
      </Sheet>
      {visSheet && me && <VisibilitySheet value={vis} people={people} meId={me.user.id} onChange={setVis} onClose={() => setVisSheet(false)} />}
    </>
  );
}
