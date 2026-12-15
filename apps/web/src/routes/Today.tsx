import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMe, usePeople } from '../lib/auth';
import { Avatar, card, muted } from '../components/Avatar';
import { ItemList } from './Items';

const CHECKLIST_KEY = 'iadult-checklist-done';

function Checklist({ role }: { role: string }) {
  const [done, setDone] = useState<string[]>(() => JSON.parse(localStorage.getItem(CHECKLIST_KEY) ?? '[]') as string[]);
  const steps = [
    { id: 'home', label: 'Add the app to your Home Screen', to: null },
    { id: 'notify', label: 'Turn on notifications', to: '/settings' },
    ...(role === 'owner' ? [{ id: 'invite', label: 'Invite someone', to: '/settings' }] : []),
    { id: 'tz', label: 'Set the household timezone and units', to: '/settings' },
  ];
  if (steps.every((s) => done.includes(s.id))) return null;
  const mark = (id: string) => {
    const next = [...new Set([...done, id])];
    setDone(next);
    localStorage.setItem(CHECKLIST_KEY, JSON.stringify(next));
  };
  return (
    <div className={`${card} mt-4`} aria-label="Getting started">
      <h2 className="mb-2 font-semibold">Getting started</h2>
      <ul className="space-y-1">
        {steps.map((s) => (
          <li key={s.id} className="flex min-h-[44px] items-center gap-3">
            <input type="checkbox" className="h-6 w-6" checked={done.includes(s.id)} onChange={() => mark(s.id)} aria-label={s.label} />
            {s.to ? <Link to={s.to} className="underline">{s.label}</Link> : <span>{s.label}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Today() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const [filter, setFilter] = useState<string | null>(null);
  return (
    <section>
      <h1 className="text-2xl font-semibold">Today</h1>
      <div role="group" aria-label="Filter by person" className="mt-3 flex items-center gap-3 overflow-x-auto py-1">
        <button
          aria-pressed={filter === null}
          onClick={() => setFilter(null)}
          className={`min-h-[44px] rounded-full border px-4 ${filter === null ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-400'}`}
        >
          Household
        </button>
        {people.map((p) => (
          <button
            key={p.id}
            aria-pressed={filter === p.id}
            aria-label={`Show ${p.name}'s items`}
            onClick={() => setFilter(filter === p.id ? null : p.id)}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center"
          >
            <Avatar person={p} size={40} ring={filter === p.id} />
          </button>
        ))}
      </div>
      {me && <Checklist role={me.user.role} />}
      <ItemList filterPersonId={filter} />
      <p className={`mt-4 text-sm ${muted}`}>Signed in as {me?.user.name}.</p>
    </section>
  );
}
