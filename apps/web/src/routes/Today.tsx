import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Brush, Car, FileText, Receipt, Settings as SettingsIcon, TriangleAlert, type LucideIcon } from 'lucide-react';
import { dashboardSubtitle, daysBetween, getDashboard, setReminderEnabledData, type Item } from '@iadult/shared';
import { useMe, usePeople } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { useSyncState } from '../lib/store/hooks';
import { Avatar, Card, EmptyState, Header, HeroCard, IconButton, Page, ProgressBar, SyncIndicator, Tabs, Tile } from '../components/ui';

const ICONS: Record<string, LucideIcon> = { bell: Bell, broom: Brush, 'file-text': FileText, car: Car, receipt: Receipt };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Today as YYYY-MM-DD in the phone's own time zone. */
export function localToday(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const CHECKLIST_KEY = 'iadult-checklist-done';

function Checklist({ role }: { role: string }) {
  const [done, setDone] = useState<string[]>(() => JSON.parse(localStorage.getItem(CHECKLIST_KEY) ?? '[]') as string[]);
  const steps = [
    { id: 'home', label: 'Add the app to your Home Screen', to: null },
    { id: 'notify', label: 'Turn on notifications', to: '/settings' },
    ...(role === 'owner' ? [{ id: 'invite', label: 'Invite someone', to: '/settings' }] : []),
    { id: 'tz', label: 'Set the household timezone and units', to: '/settings' },
  ];
  const nav = useNavigate();
  if (steps.every((s) => done.includes(s.id))) return null;
  const mark = (id: string) => {
    const next = [...new Set([...done, id])];
    setDone(next);
    localStorage.setItem(CHECKLIST_KEY, JSON.stringify(next));
  };
  return (
    <Card aria-label="Getting started">
      <h2 className="mb-1 text-base font-semibold">Getting started</h2>
      <ul>
        {steps.map((s) => (
          <li key={s.id} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-6" checked={done.includes(s.id)} onChange={() => mark(s.id)} aria-label={s.label} />
            {s.to ? (
              <button type="button" className="text-left underline" onClick={() => nav(s.to!)}>{s.label}</button>
            ) : (
              <span>{s.label}</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function expiringText(dueAt: string, today: string): string {
  const d = daysBetween(today, dueAt);
  if (d < 0) return 'expired';
  if (d <= 60) return d === 1 ? '1 day' : `${d} days`;
  const m = Math.round(d / 30);
  return `${m} months`;
}

export function Today() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const navigate = useNavigate();
  const sync = useSyncState();
  const items = useItems();
  const [tab, setTab] = useState('All');
  const [filter, setFilter] = useState<string | null>(null);
  const today = localToday();

  const dash = useMemo(() => (items ? getDashboard(items, { today, assigneeId: filter, locale: me?.user.locale }) : null), [items, today, filter, me?.user.locale]);
  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  if (!dash || !user) return null;

  const types = [...new Set(dash.tiles.map((t) => byId.get(t.id)?.type ?? 'reminder'))].sort();
  const tabs = ['All', ...types.map(cap)];
  const tiles = dash.tiles.filter((t) => tab === 'All' || cap(byId.get(t.id)?.type ?? '') === tab);
  const patch = (id: string, f: (i: Item) => Partial<Item>) => {
    const it = byId.get(id);
    if (it) void updateItem(user, id, f(it) as never);
  };

  return (
    <Page>
      <Header
        title={`Hi ${me?.user.name.split(' ')[0] ?? ''}`}
        subtitle={dashboardSubtitle(dash.counts)}
        action={<IconButton icon={SettingsIcon} label="Settings" to="/settings" />}
      />
      <div className="grid grid-cols-2 gap-3">
        <HeroCard className="flex min-h-36 flex-col justify-between">
          <button type="button" className="text-left" onClick={() => dash.nextUp && navigate(`/item/${dash.nextUp.itemId}`)} disabled={!dash.nextUp}>
            <span className="block text-sm opacity-80">Next up</span>
            <span className="block text-lg font-semibold leading-tight">{dash.nextUp?.title ?? 'All clear'}</span>
            <span className="block text-sm opacity-90">{dash.nextUp?.subtitle ?? 'Nothing due'}</span>
          </button>
          {dash.nextUp?.progress !== undefined && <ProgressBar value={dash.nextUp.progress} label="Progress to the next due date" />}
        </HeroCard>
        <Card className="flex min-h-36 flex-col justify-between">
          <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-warn text-on-warn">
            <TriangleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <button type="button" className="text-left" onClick={() => navigate('/docs')}>
            <span className="block text-sm text-ink-2">Expiring</span>
            <span className="block text-lg font-semibold">{dash.expiring.count} {dash.expiring.count === 1 ? 'doc' : 'docs'}</span>
            <span className="block truncate text-sm text-ink-2">
              {dash.expiring.nearest ? `${dash.expiring.nearest.title} · ${expiringText(dash.expiring.nearest.dueAt, today)}` : 'Nothing expiring'}
            </span>
          </button>
        </Card>
      </div>

      <Tabs label="Categories" tabs={tabs} value={tabs.includes(tab) ? tab : 'All'} onChange={setTab} />

      {tiles.length === 0 ? (
        <EmptyState title="No reminders yet" text="Tap the orange plus to add your first reminder." />
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {tiles.map((t) => (
            <li key={t.id} className="contents">
              <Tile
                icon={ICONS[t.icon] ?? Bell}
                title={t.title}
                subtitle={t.subtitle}
                enabled={t.enabled}
                pinned={t.pinned}
                href={t.href}
                onToggle={(v) => patch(t.id, (i) => ({ data: setReminderEnabledData(i.data, v) }) as Partial<Item>)}
                onPin={() => patch(t.id, () => ({ pinned: false }))}
              />
            </li>
          ))}
        </ul>
      )}

      {me && <Checklist role={me.user.role} />}

      <div className="flex items-center justify-between text-sm text-ink-2">
        <span>{new Intl.DateTimeFormat(me?.user.locale ?? 'en', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date())}</span>
        <SyncIndicator state={sync} />
        <ul aria-label="Show whose reminders" className="flex items-center -space-x-1">
          {people.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={filter === p.id}
                aria-label={`Show ${p.name}'s items`}
                onClick={() => setFilter(filter === p.id ? null : p.id)}
                className={`flex size-11 items-center justify-center rounded-full ${filter === p.id ? 'ring-2 ring-accent' : ''}`}
              >
                <Avatar initials={p.initials} color={p.color} name={p.name} size={32} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Page>
  );
}
