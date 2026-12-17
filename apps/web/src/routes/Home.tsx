import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CarFront, ChevronRight, ListChecks, Package, Receipt, Settings as SettingsIcon, StickyNote, type LucideIcon } from 'lucide-react';
import { v7 as uuidv7 } from 'uuid';
import { checklistProgress, completeChore, getVehicleSummary, listChores, undoCompletion, type Item } from '@iadult/shared';
import { useMe, usePeople } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { Avatar, Card, Header, IconButton, ListRow, Page, ProgressBar, RoundCheck } from '../components/ui';
import { localToday } from './Today';

function Section({ title, to, count, children }: { title: string; to: string; count: number; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-2">
      <div className="mx-1 flex items-baseline justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        <Link to={to} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">See all ({count})</Link>
      </div>
      {children}
    </section>
  );
}

/** A small tile in a sideways-scrolling row (checklists, cars and things). */
function MiniTile({ icon: Icon, title, subtitle, onClick, children }: { icon: LucideIcon; title: string; subtitle: string; onClick: () => void; children?: ReactNode }) {
  return (
    <li className="shrink-0">
      <button type="button" onClick={onClick} className="flex min-h-28 w-40 flex-col justify-between gap-2 rounded-card bg-card p-4 text-left text-ink shadow-card">
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-page">
          <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="block w-full">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-sm text-ink-2">{subtitle}</span>
          {children}
        </span>
      </button>
    </li>
  );
}

const Empty = ({ text }: { text: string }) => <Card><p className="text-sm text-ink-2">{text}</p></Card>;

/** The Home tab: chores, checklists, cars and things, and the other lists, each as a short preview. */
export function Home() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const nav = useNavigate();
  const chores = useItems('chore');
  const lists = useItems('checklist');
  const cars = useItems('vehicle');
  const assets = useItems('asset');
  const reminders = useItems('reminder');
  const bills = useItems('bill');
  const notes = useItems('note');
  const [undo, setUndo] = useState<{ itemId: string; completionId: string } | null>(null);
  if (!chores || !lists || !cars || !assets || !reminders || !bills || !notes) return null;

  const today = localToday();
  const byId = new Map(people.map((p) => [p.id, p]));
  const canEdit = !!me && me.user.role !== 'viewer';
  const allChores = listChores(chores, { today });
  const openChores = allChores.filter((r) => r.status !== 'done');
  const activeLists = lists.filter((l) => !l.archivedAt);
  const things = [...cars, ...assets];

  const complete = (id: string) => {
    const c = chores.find((x) => x.id === id);
    if (!c || !user || !canEdit || (me!.user.role === 'member' && c.assigneeId && c.assigneeId !== me!.user.id)) return;
    const cid = uuidv7();
    const patch = completeChore(c, { by: user.id, at: Date.now(), today, id: cid });
    void updateItem(user, id, { data: patch.data as Item['data'], assigneeId: patch.assigneeId, status: patch.status });
    setUndo({ itemId: id, completionId: cid });
  };
  const undoLast = () => {
    const c = undo && chores.find((x) => x.id === undo.itemId);
    const patch = c && user ? undoCompletion(c, undo!.completionId, Date.now()) : null;
    if (patch && user) void updateItem(user, c!.id, { data: patch.data as Item['data'], assigneeId: patch.assigneeId, status: patch.status });
    setUndo(null);
  };

  const thingSubtitle = (v: Item) => {
    if (v.type === 'vehicle') {
      const next = getVehicleSummary(v.data, today).next;
      return next ? `${next.title} ${next.subtitle}` : [v.data.make, v.data.model].filter(Boolean).join(' ') || 'Car';
    }
    return [v.data.kind, v.data.brand].filter(Boolean).join(' · ') || 'Thing';
  };

  const others: { label: string; type: string; icon: LucideIcon; items: Item[] }[] = [
    { label: 'Reminders', type: 'reminder', icon: Bell, items: reminders },
    { label: 'Bills', type: 'bill', icon: Receipt, items: bills },
    { label: 'Notes', type: 'note', icon: StickyNote, items: notes },
  ];

  return (
    <Page>
      <Header title="Home" subtitle="Everything your household runs on" action={<IconButton icon={SettingsIcon} label="Settings" to="/settings" />} />

      <Section title="Chores" to="/chores" count={chores.length}>
        {openChores.length ? (
          <Card className="py-1">
            <ul>
              {openChores.slice(0, 3).map((r) => {
                const who = r.assigneeId ? byId.get(r.assigneeId) : undefined;
                return (
                  <ListRow
                    key={r.id}
                    title={r.title}
                    subtitle={[r.dueText, who?.name].filter(Boolean).join(' · ')}
                    onClick={() => nav(`/item/${r.id}`)}
                    leading={canEdit ? <RoundCheck checked={false} label={`Done: ${r.title}`} onChange={() => complete(r.id)} /> : undefined}
                    trailing={who ? <Avatar initials={who.initials} color={who.color} name={who.name} /> : undefined}
                  />
                );
              })}
            </ul>
          </Card>
        ) : (
          <Empty text={chores.length ? 'All chores done for now.' : 'No chores yet. Tap the orange plus to add one.'} />
        )}
        {undo && (
          <div role="status" className="flex items-center justify-between rounded-card bg-dark-card p-3 text-on-dark">
            <span>Marked done.</span>
            <button type="button" className="min-h-11 px-3 font-semibold underline" onClick={undoLast}>Undo</button>
          </div>
        )}
      </Section>

      <Section title="Checklists" to="/checklists" count={activeLists.length}>
        {activeLists.length ? (
          <ul aria-label="Checklists" className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
            {activeLists.map((l) => {
              const cp = checklistProgress(l.data);
              return (
                <MiniTile key={l.id} icon={ListChecks} title={l.title} subtitle={`${cp.done} / ${cp.total} done`} onClick={() => nav(`/item/${l.id}`)}>
                  <span className="mt-2 block"><ProgressBar value={cp.total ? cp.done / cp.total : 0} label={`${l.title} progress`} tone="accent" /></span>
                </MiniTile>
              );
            })}
          </ul>
        ) : (
          <Empty text="No checklists yet. Tap the orange plus to make one." />
        )}
      </Section>

      <Section title="Cars & things" to="/things" count={things.length}>
        {things.length ? (
          <ul aria-label="Cars and things" className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
            {things.map((v) => (
              <MiniTile key={v.id} icon={v.type === 'vehicle' ? CarFront : Package} title={v.title} subtitle={thingSubtitle(v)} onClick={() => nav(`/item/${v.id}`)} />
            ))}
          </ul>
        ) : (
          <Empty text="No cars or things yet. Tap the orange plus to add one." />
        )}
      </Section>

      <section aria-label="Reminders, bills and notes" className="space-y-2">
        <h2 className="mx-1 text-lg font-bold">Reminders, bills &amp; notes</h2>
        <Card className="py-1">
          <ul>
            {others.map(({ label, type, icon: Icon, items }) => (
              <ListRow
                key={type}
                title={label}
                subtitle={items.length ? `${items.length} · latest: ${items[0]!.title}` : 'None yet'}
                onClick={() => nav(`/items/${type}`)}
                leading={<span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-page"><Icon size={20} strokeWidth={1.8} aria-hidden="true" /></span>}
                trailing={<ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" className="text-ink-2" />}
              />
            ))}
          </ul>
        </Card>
      </section>
    </Page>
  );
}
