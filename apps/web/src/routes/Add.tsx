import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, FileText, Home, Car, Receipt, StickyNote, ListChecks, CarFront } from 'lucide-react';
import { useMe, usePeople } from '../lib/auth';
import { createDocument, createItem, updateItem, type LocalUser } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { useItems } from '../lib/store/hooks';
import { syncNow } from '../lib/store/sync';
import { fieldCls, PrimaryButton, SecondaryButton, Sheet } from '../components/ui';
import {
  addMaintenanceRule, listRooms, newChecklist, ROOM_LIST_TYPE, savedRooms, completeService, logOdometer, MAINTENANCE_PRESETS, QUICK_LABELS, quickItem,
  rulesOf, suggestDefaults, type Item, type QuickType, type Repeat,
} from '@iadult/shared';
import { localToday } from './Today';
import { prepareUpload } from '../lib/imaging';
import { ThingForm } from '../components/ThingForm';
import { AssigneePicker, RepeatPicker, VisibilitySheet, type AssignValue, type VisibilityValue } from '../components/Pickers';

const ICONS = { reminder: Bell, document: FileText, chore: Home, thing: CarFront, vehiclelog: Car, bill: Receipt, note: StickyNote, template: ListChecks } as const;
const OPTIONS = (Object.keys(ICONS) as QuickType[]).map((value) => ({ value, label: QUICK_LABELS[value], icon: ICONS[value] }));

/** "week", "2 weeks", "month", "3 months": reads after "every". */
function everyText(r: Repeat): string {
  if (r.unit === 'days' && r.n % 7 === 0) return r.n === 7 ? 'week' : `${r.n / 7} weeks`;
  return r.n === 1 ? r.unit.replace(/s$/, '') : `${r.n} ${r.unit}`;
}

export function Add() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const nav = useNavigate();
  const vehicles = useItems('vehicle') ?? [];
  const chores = useItems('chore');
  const roomItems = useItems(ROOM_LIST_TYPE);
  const rooms = useMemo(() => listRooms(chores ?? [], [], savedRooms(roomItems ?? [])), [chores, roomItems]);
  const [room, setRoom] = useState('');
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
  const [otherService, setOtherService] = useState('');
  const [steps, setSteps] = useState('');
  const suggestion = useMemo(() => (kind ? suggestDefaults(kind, { title, today }) : null), [kind, title, today]);
  const close = () => nav(-1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cam = useRef<HTMLInputElement>(null);
  const takePhoto = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f || !user) return;
    const up = await prepareUpload(f);
    const doc = await createDocument(user, { title: `Photo ${today}`, category: 'Other', sensitive: false, visibility: 'household', files: [up] });
    done(`/item/${doc.id}`);
  };

  const [params] = useSearchParams();
  const preset = params.get('type');
  const pick = (k: QuickType) => {
    if (k === 'document') return nav('/docs/new', { replace: true });
    setKind(k);
    const d = suggestDefaults(k, { today });
    setDue(d.dueDate ?? '');
    setRepeat(d.repeat);
  };
  const suggestionApplied = !!suggestion?.repeat && !!repeat && repeat.n === suggestion.repeat.n && repeat.unit === suggestion.repeat.unit;
  const applySuggestion = () => {
    if (!suggestion) return;
    setRepeat(suggestion.repeat);
    if (!due) setDue(suggestion.dueDate ?? today);
  };
  // Opened from a section (e.g. Chores): start on that type's form.
  useEffect(() => {
    if (preset && preset in ICONS) pick(preset as QuickType);
  }, [preset]);
  const done = (to: string) => {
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

  const lastTap = useRef(0);
  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (saving || Date.now() - lastTap.current < 700) return;
    lastTap.current = Date.now();
    if (!user) {
      setError('Still signing in. Wait a moment and tap Save again.');
      return;
    }
    if (!kind) return;
    setSaving(true);
    setError(null);
    try {
      await doSave(user, kind);
    } catch (err) {
      setError(`Could not save: ${err instanceof Error ? err.message : 'unknown error'}`);
    } finally {
      setSaving(false);
    }
  };
  const doSave = async (user: LocalUser, kind: QuickType) => {
    if (kind === 'vehiclelog') {
      const v: Item | undefined = vehicles.find((x) => x.id === (vehicleId || (vehicles.length === 1 ? vehicles[0]!.id : '')));
      if (!v) return;
      let data: Record<string, unknown> = { ...v.data };
      if (odo.trim() !== '' && Number.isFinite(+odo)) data = logOdometer(data, +odo, today, today);
      const tpl = service === 'other' ? (otherService.trim() ? { name: otherService.trim() } : undefined) : MAINTENANCE_PRESETS[service];
      if (tpl) {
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
    if (kind === 'template' || kind === 'document' || kind === 'thing') return;
    if (!title.trim()) return;
    const q = quickItem(kind, { title, dueDate: due, repeat, amount: amount.trim() === '' ? null : +amount, notes });
    if (kind === 'chore' && room.trim()) q.data.room = room.trim();
    const created = await createItem(user, { type: q.type, title: q.title, status: 'open', data: q.data as Item['data'], ...vis, ...assign });
    // A new chore lands on the Chores page, where it is ticked off and edited.
    done(kind === 'chore' ? '/chores' : `/item/${created.id}`);
  };

  const createList = async () => {
    if (!user || saving) return;
    const c = newChecklist(title, steps, () => crypto.randomUUID());
    if (!c) return;
    setSaving(true);
    try {
      const created = await createItem(user, { type: 'checklist', title: c.title, status: 'open', data: c.data as Item['data'], ...vis });
      done(`/item/${created.id}`);
    } finally {
      setSaving(false);
    }
  };

  const heading = kind ? QUICK_LABELS[kind] : 'Add';
  return (
    <>
      <Sheet open title={heading} onClose={close}>
        {!kind && (
          <ul aria-label="What are you adding?" className="grid grid-cols-2 gap-3">
            {OPTIONS.map(({ value: v, label: l, icon: Icon }) => (
              <li key={v}>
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
          <div className="space-y-3">
            <input className={fieldCls} autoFocus aria-label="Checklist name" placeholder="Name, e.g. Holiday packing" value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea className={fieldCls} aria-label="Steps, one per line" rows={6} placeholder="One step per line" value={steps} onChange={(e) => setSteps(e.target.value)} />
            <PrimaryButton disabled={!title.trim() || saving} onClick={() => void createList()}>Create checklist</PrimaryButton>
          </div>
        )}
        {kind === 'thing' && user && <ThingForm user={user} onSaved={(v) => done(`/item/${v.id}`)} />}
        {kind === 'vehiclelog' && !vehicles.length && (
          <div className="space-y-3">
            <p>Add a car first, then you can log miles and service.</p>
            <PrimaryButton onClick={() => setKind('thing')}>Add car</PrimaryButton>
          </div>
        )}
        {kind && kind !== 'template' && kind !== 'thing' && !(kind === 'vehiclelog' && !vehicles.length) && (
          <form className="space-y-4" onSubmit={(e) => void save(e)}>
            {kind === 'vehiclelog' ? (
              <>
                <label className="block">
                  <span className="mb-1 block font-medium">Vehicle</span>
                  <select className={fieldCls} value={vehicleId || (vehicles.length === 1 ? vehicles[0]!.id : '')} onChange={(e) => setVehicleId(e.target.value)}>
                    {vehicles.length !== 1 && <option value="">Choose a vehicle…</option>}
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
                  </select>
                </label>
                <button type="button" className="text-sm font-semibold text-accent" onClick={() => setKind('thing')}>+ Add a new car</button>
                <input className={fieldCls} aria-label="Odometer" inputMode="numeric" placeholder="Miles now" value={odo} onChange={(e) => setOdo(e.target.value)} />
                <label className="block">
                  <span className="mb-1 block font-medium">Service done</span>
                  <select className={fieldCls} value={service} onChange={(e) => setService(e.target.value)}>
                    <option value="">None</option>
                    {Object.entries(MAINTENANCE_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.name}</option>)}
                    <option value="other">Other…</option>
                  </select>
                </label>
                {service === 'other' && (
                  <input className={fieldCls} aria-label="Other service" placeholder="What was done? e.g. Brake pads" value={otherService} onChange={(e) => setOtherService(e.target.value)} />
                )}
              </>
            ) : (
              <>
                <label className="block">
                  <span className="mb-1 block font-medium">What is it?</span>
                  <input className={fieldCls} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                {kind === 'chore' && (
                  <label className="block">
                    <span className="mb-1 block font-medium">Room</span>
                    <input className={fieldCls} list="add-chore-rooms" placeholder="e.g. Kitchen" value={room} onChange={(e) => setRoom(e.target.value)} />
                    <datalist id="add-chore-rooms">{rooms.map((r) => <option key={r} value={r} />)}</datalist>
                  </label>
                )}
                {kind === 'bill' && (
                  <label className="block">
                    <span className="mb-1 block font-medium">Amount (optional)</span>
                    <input className={fieldCls} inputMode="decimal" placeholder="e.g. 45.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </label>
                )}
                {kind !== 'note' && (
                  <label className="block">
                    <span className="mb-1 block font-medium">Due date</span>
                    <input className={fieldCls} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
                  </label>
                )}
                {suggestion && (suggestion.repeat || suggestion.everyMiles) && title.trim() && (
                  <SecondaryButton onClick={applySuggestion} disabled={suggestionApplied}>
                    {suggestionApplied ? '✓ Repeats every ' : 'Use suggested: every '}
                    {suggestion.repeat ? everyText(suggestion.repeat) : ''}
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
            {error && <p role="alert" className="font-medium text-danger">{error}</p>}
            <PrimaryButton type="submit" keepFocus onPointerUp={() => void save()} disabled={saving || (kind === 'vehiclelog' ? !vehicleId && vehicles.length !== 1 : !title.trim())}>{saving ? 'Saving…' : 'Save'}</PrimaryButton>
          </form>
        )}
      </Sheet>
      {visSheet && me && <VisibilitySheet value={vis} people={people} meId={me.user.id} onChange={setVis} onClose={() => setVisSheet(false)} />}
    </>
  );
}
