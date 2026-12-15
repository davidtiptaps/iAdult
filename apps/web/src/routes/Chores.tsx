import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  checklistProgress, CHECKLIST_TEMPLATES, cloneChecklistTemplate, completeChore, getWeeklyProgress, listChores, listRooms,
  stepsOf, toggleChecklistItem, undoCompletion, weekStart, type Item, type Repeat,
} from '@iadult/shared';
import { v7 as uuidv7 } from 'uuid';
import { useMe, usePeople } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { createItem, updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { localToday } from './Today';
import { RepeatPicker } from '../components/Pickers';
import { Avatar, Card, DarkCard, EmptyState, fieldCls, Header, HeroCard, ListRow, Page, PrimaryButton, ProgressBar, RoundCheck, SecondaryButton, Sheet, Tabs } from '../components/ui';

const ALL = 'All';

export function Chores() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const chores = useItems('chore');
  const lists = useItems('checklist');
  const [room, setRoom] = useState(ALL);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: '', room: '', due: localToday(), assigneeId: '', mode: 'fixed' });
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [toast, setToast] = useState<{ itemId: string; completionId: string } | null>(null);
  const today = localToday();
  const canEdit = !!me && me.user.role !== 'viewer';
  const byId = new Map(people.map((p) => [p.id, p]));
  const rooms = useMemo(() => listRooms(chores ?? []), [chores]);
  if (!chores || !lists) return null;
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

  const addChore = async () => {
    if (!user || !form.title.trim()) return;
    await createItem(user, {
      type: 'chore', title: form.title.trim(), status: 'open', assigneeId: form.assigneeId || null,
      data: { dueDate: form.due, room: form.room, repeatMode: form.mode, ...(repeat ? { repeat: { unit: repeat.unit, n: repeat.n } } : {}) },
    });
    setForm({ ...form, title: '' });
    setRepeat(null);
    setAdding(false);
  };

  const list = lists.find((l) => !l.archivedAt);
  const cp = list ? checklistProgress(list.data) : null;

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
                  trailing={who ? <Avatar initials={who.initials} color={who.color} name={who.name} /> : undefined}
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
      {canEdit && <PrimaryButton onClick={() => setAdding(true)}><Plus size={18} className="mr-1 inline" aria-hidden /> Add chore</PrimaryButton>}

      {list && cp ? (
        <DarkCard className="space-y-2">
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
        </DarkCard>
      ) : (
        canEdit && (
          <Card className="space-y-2">
            <h2 className="text-lg font-semibold">Seasonal checklist</h2>
            <div className="flex flex-wrap gap-2">
              {Object.entries(CHECKLIST_TEMPLATES).map(([id, t]) => (
                <SecondaryButton
                  key={id}
                  onClick={() => {
                    const c = cloneChecklistTemplate(id, () => uuidv7());
                    if (c && user) void createItem(user, { type: 'checklist', title: c.title, status: 'open', data: c.data as Item['data'] });
                  }}
                >
                  Start {t.name}
                </SecondaryButton>
              ))}
            </div>
          </Card>
        )
      )}

      <Sheet open={adding} title="Add chore" onClose={() => setAdding(false)}>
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
          <PrimaryButton onClick={() => void addChore()} disabled={!form.title.trim()}>Save chore</PrimaryButton>
        </div>
      </Sheet>
    </Page>
  );
}
