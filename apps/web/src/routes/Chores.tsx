import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  checklistProgress, CHECKLIST_TEMPLATES, choresInRoom, cloneChecklistTemplate, completeChore, getWeeklyProgress, listChores, listRooms, moveRoom, newChecklist, renameRoomList, ROOM_LIST_TYPE, savedRooms, seasonOf,
  stepsOf, toggleChecklistItem, undoCompletion, weekStart, type Item, type Repeat,
} from '@iadult/shared';
import { v7 as uuidv7 } from 'uuid';
import { useMe, usePeople } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { createItem, deleteItem, updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { localToday } from './Today';
import { RepeatPicker } from '../components/Pickers';
import { Avatar, Card, ConfirmSheet, DarkCard, EmptyState, fieldCls, Header, HeroCard, ListRow, Page, PrimaryButton, ProgressBar, RoundCheck, SecondaryButton, Sheet, Tabs } from '../components/ui';

const ALL = 'All';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function Chores() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const chores = useItems('chore');
  const lists = useItems('checklist');
  const [room, setRoom] = useState(ALL);
  const [adding, setAdding] = useState(false);
  const blank = { title: '', room: '', due: localToday(), assigneeId: '', mode: 'fixed', seasonOn: false, from: '04', to: '10' };
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newList, setNewList] = useState<{ title: string; steps: string } | null>(null);
  const [deleteListId, setDeleteListId] = useState<string | null>(null);
  const roomItems = useItems(ROOM_LIST_TYPE);
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [toast, setToast] = useState<{ itemId: string; completionId: string } | null>(null);
  const today = localToday();
  const canEdit = !!me && me.user.role !== 'viewer';
  const byId = new Map(people.map((p) => [p.id, p]));
  const rooms = useMemo(() => listRooms(chores ?? [], [], savedRooms(roomItems ?? [])), [chores, roomItems]);
  if (!chores || !lists || !roomItems) return null;
  const rows = listChores(chores, { today, roomId: room === ALL ? null : room });
  const progress = getWeeklyProgress(chores, weekStart(today));
  const find = (id: string) => chores.find((c) => c.id === id)!;
  const canComplete = (c: Item) => canEdit && (me!.user.role !== 'member' || !c.assigneeId || c.assigneeId === me!.user.id);

  const toggle = (id: string, completionId: string | null, isDone: boolean) => {
    const c = find(id);
    if (!user || !canComplete(c)) return;
    if (isDone) {
      const patch = completionId ? undoCompletion(c, completionId, Date.now()) : null;
      if (patch) void updateItem(user, id, { data: patch.data as Item['data'], assigneeId: patch.assigneeId, status: patch.status });
      return;
    }
    const cid = uuidv7();
    const patch = completeChore(c, { by: user.id, at: Date.now(), today, id: cid });
    void updateItem(user, id, { data: patch.data as Item['data'], assigneeId: patch.assigneeId, status: patch.status });
    setToast({ itemId: id, completionId: cid });
  };

  const lastDay = (mm: string) => String(new Date(Date.UTC(2025, Number(mm), 0)).getUTCDate()).padStart(2, '0');
  const seasonData = () => (form.seasonOn ? { season: { from: `${form.from}-01`, to: `${form.to}-${lastDay(form.to)}` } } : {});
  const openAdd = () => { setEditId(null); setForm(blank); setRepeat(null); setAdding(true); };
  const openEdit = (id: string) => {
    const c = find(id);
    const se = seasonOf(c.data);
    const r = c.data.repeat as Repeat | undefined;
    setEditId(id);
    setForm({
      title: c.title, room: typeof c.data.room === 'string' ? c.data.room : '', due: typeof c.data.dueDate === 'string' ? c.data.dueDate : localToday(),
      assigneeId: c.assigneeId ?? '', mode: c.data.repeatMode === 'after' ? 'after' : 'fixed',
      seasonOn: !!se, from: se ? se.from.slice(0, 2) : '04', to: se ? se.to.slice(0, 2) : '10',
    });
    setRepeat(r ?? null);
    setAdding(true);
  };
  const addChore = async () => {
    if (!user || !form.title.trim()) return;
    const base = { dueDate: form.due, room: form.room, repeatMode: form.mode, ...(repeat ? { repeat: { unit: repeat.unit, n: repeat.n } } : {}), ...seasonData() };
    if (editId) {
      const cur = find(editId);
      const { repeat: _r, season: _s, ...keep } = cur.data;
      void _r; void _s;
      await updateItem(user, editId, { title: form.title.trim(), assigneeId: form.assigneeId || null, data: { ...keep, ...base } as Item['data'] });
    } else {
      await createItem(user, { type: 'chore', title: form.title.trim(), status: 'open', assigneeId: form.assigneeId || null, data: base as Item['data'] });
    }
    setForm(blank);
    setRepeat(null);
    setEditId(null);
    setAdding(false);
  };

  /** Writes the room order, creating the saved list the first time. */
  const saveRooms = (next: string[]) => {
    if (!user) return;
    const cur = roomItems.find((r) => !r.deletedAt);
    if (cur) void updateItem(user, cur.id, { data: { rooms: next } as Item['data'] });
    else void createItem(user, { type: ROOM_LIST_TYPE, title: 'Rooms', data: { rooms: next } as Item['data'] });
  };
  const rename = (from: string, to: string) => {
    if (!user || !to.trim() || to.trim() === from) return;
    for (const id of choresInRoom(chores, from)) void updateItem(user, id, { data: { ...find(id).data, room: to.trim() } as Item['data'] });
    saveRooms(renameRoomList(rooms, from, to));
    if (room === from) setRoom(to.trim());
  };

  const activeLists = lists.filter((l) => !l.archivedAt);
  const createList = () => {
    const c = newList && newChecklist(newList.title, newList.steps, () => uuidv7());
    if (c && user) void createItem(user, { type: 'checklist', title: c.title, status: 'open', data: c.data as Item['data'] });
    setNewList(null);
  };

  return (
    <Page>
      <Header title="Home & chores" subtitle="Keep the house running" />
      <HeroCard className="space-y-2">
        <p className="text-sm opacity-80">This week</p>
        <h2 className="text-xl font-bold">{progress.done} of {progress.total} done</h2>
        <ProgressBar value={progress.total ? progress.done / progress.total : 0} label="Weekly chore progress" />
      </HeroCard>
      <Tabs label="Rooms" tabs={[ALL, ...rooms]} value={room} onChange={setRoom} />
      {rows.length ? (
        <Card>
          <ul>
            {rows.map((r) => {
              const who = r.assigneeId ? byId.get(r.assigneeId) : undefined;
              const done = r.status === 'done';
              return (
                <ListRow
                  key={r.id}
                  title={r.title}
                  subtitle={done ? 'Done' : r.dueText}
                  done={done}
                  leading={<RoundCheck checked={done} label={`${done ? 'Undo' : 'Done'}: ${r.title}`} onChange={() => toggle(r.id, r.lastCompletionId, done)} />}
                  trailing={
                    <span className="flex items-center gap-2">
                      {canEdit && <button type="button" aria-label={`Edit ${r.title}`} className="min-h-11 px-2 text-sm font-semibold text-accent" onClick={() => openEdit(r.id)}>Edit</button>}
                      {who ? <Avatar initials={who.initials} color={who.color} name={who.name} /> : undefined}
                    </span>
                  }
                />
              );
            })}
          </ul>
        </Card>
      ) : (
        <EmptyState title="No chores here" text="Add one to start the week." />
      )}
      {toast && (
        <div role="status" className="flex items-center justify-between rounded-card bg-dark-card p-3 text-on-dark">
          <span>Marked done.</span>
          <button
            type="button"
            className="min-h-11 px-3 font-semibold underline"
            onClick={() => {
              const c = find(toast.itemId);
              const patch = user ? undoCompletion(c, toast.completionId, Date.now()) : null;
              if (patch && user) void updateItem(user, c.id, { data: patch.data as Item['data'], assigneeId: patch.assigneeId, status: patch.status });
              setToast(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
      {canEdit && <SecondaryButton onClick={() => setManaging(true)}>Manage rooms</SecondaryButton>}
      {canEdit && <PrimaryButton onClick={openAdd}><Plus size={18} className="mr-1 inline" aria-hidden /> Add chore</PrimaryButton>}

      {activeLists.map((list) => {
        const cp = checklistProgress(list.data);
        return (
          <DarkCard key={list.id} className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{list.title}</h2>
              <span className="text-sm opacity-80">{cp.done} / {cp.total}</span>
            </div>
            <ProgressBar value={cp.total ? cp.done / cp.total : 0} label={`${list.title} progress`} tone="accent" />
            <p className="text-sm opacity-90">{cp.next ? `Next: ${cp.next.text}` : 'All steps done'}</p>
            <ul>
              {stepsOf(list.data).map((s) => (
                <li key={s.id} className="flex min-h-11 items-center gap-3">
                  <RoundCheck checked={s.done} label={s.text} onChange={() => user && canEdit && void updateItem(user, list.id, { data: toggleChecklistItem(list.data, s.id) as Item['data'] })} />
                  <span className={s.done ? 'line-through opacity-60' : ''}>{s.text}</span>
                </li>
              ))}
            </ul>
            {canEdit && (
              <button type="button" aria-label={`Delete checklist ${list.title}`} className="min-h-11 text-sm font-semibold underline" onClick={() => setDeleteListId(list.id)}>
                Delete checklist
              </button>
            )}
          </DarkCard>
        );
      })}
      {canEdit && (
        <Card className="space-y-2">
          <h2 className="text-lg font-semibold">Checklists</h2>
          <p className="text-sm text-ink-2">Make your own to-do list, or start from a ready-made one.</p>
          <PrimaryButton onClick={() => setNewList({ title: '', steps: '' })}><Plus size={18} className="mr-1 inline" aria-hidden /> New checklist</PrimaryButton>
          <div className="flex flex-wrap gap-2">
            {Object.entries(CHECKLIST_TEMPLATES).map(([id, t]) => (
              <SecondaryButton
                key={id}
                onClick={() => {
                  const c = cloneChecklistTemplate(id, () => uuidv7());
                  if (c && user) void createItem(user, { type: 'checklist', title: c.title, status: 'open', data: c.data as Item['data'] });
                }}
              >
                {t.name}
              </SecondaryButton>
            ))}
          </div>
        </Card>
      )}
      <Sheet open={!!newList} title="New checklist" onClose={() => setNewList(null)}>
        {newList && (
          <div className="space-y-3">
            <input className={fieldCls} aria-label="Checklist name" placeholder="Name, e.g. Holiday packing" value={newList.title} onChange={(e) => setNewList({ ...newList, title: e.target.value })} />
            <textarea className={fieldCls} aria-label="Steps, one per line" rows={6} placeholder={'One step per line'} value={newList.steps} onChange={(e) => setNewList({ ...newList, steps: e.target.value })} />
            <PrimaryButton disabled={!newList.title.trim()} onClick={createList}>Create checklist</PrimaryButton>
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={!!deleteListId}
        title="Delete this checklist?"
        text="It will be removed for everyone in the household."
        confirmLabel="Delete checklist"
        onCancel={() => setDeleteListId(null)}
        onConfirm={() => { if (user && deleteListId) void deleteItem(user, deleteListId); setDeleteListId(null); }}
      />

      <Sheet open={adding} title={editId ? 'Edit chore' : 'Add chore'} onClose={() => setAdding(false)}>
        <div className="space-y-3">
          <input className={fieldCls} aria-label="Chore name" placeholder="What needs doing?" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className={fieldCls} aria-label="Room" list="chore-rooms" placeholder="Room" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} />
          <datalist id="chore-rooms">{rooms.map((r) => <option key={r} value={r} />)}</datalist>
          <input className={fieldCls} aria-label="First due date" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
          <RepeatPicker value={repeat} onChange={setRepeat} />
          {repeat && (
            <select className={fieldCls} aria-label="Schedule type" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              <option value="fixed">Fixed schedule</option>
              <option value="after">Days after it is done</option>
            </select>
          )}
          <select className={fieldCls} aria-label="Assignee" value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
            <option value="">Nobody</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={form.seasonOn} onChange={(e) => setForm({ ...form, seasonOn: e.target.checked })} /> Only in season
          </label>
          {form.seasonOn && (
            <div className="flex items-center gap-2">
              <select className={fieldCls} aria-label="Season starts" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })}>
                {MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
              </select>
              <span>to</span>
              <select className={fieldCls} aria-label="Season ends" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })}>
                {MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
              </select>
            </div>
          )}
          <PrimaryButton onClick={() => void addChore()} disabled={!form.title.trim()}>Save chore</PrimaryButton>
          {editId && (
            <SecondaryButton danger onClick={() => setConfirmDelete(true)}>Delete chore</SecondaryButton>
          )}
        </div>
      </Sheet>
      <ConfirmSheet
        open={confirmDelete}
        title="Delete this chore?"
        text="It will be removed for everyone in the household."
        confirmLabel="Delete chore"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => { setConfirmDelete(false); if (user && editId) void deleteItem(user, editId); setAdding(false); setEditId(null); }}
      />

      <Sheet open={managing} title="Manage rooms" onClose={() => setManaging(false)}>
        <ul className="space-y-2">
          {rooms.map((r, i) => (
            <li key={r} className="flex items-center gap-2">
              <input className={fieldCls} aria-label={`Rename ${r}`} defaultValue={r} onBlur={(e) => rename(r, e.target.value)} />
              <button type="button" aria-label={`Move ${r} up`} disabled={i === 0} className="min-h-11 px-2 disabled:opacity-30" onClick={() => saveRooms(moveRoom(rooms, i, i - 1))}>↑</button>
              <button type="button" aria-label={`Move ${r} down`} disabled={i === rooms.length - 1} className="min-h-11 px-2 disabled:opacity-30" onClick={() => saveRooms(moveRoom(rooms, i, i + 1))}>↓</button>
            </li>
          ))}
        </ul>
      </Sheet>
    </Page>
  );
}
