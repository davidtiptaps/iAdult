import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SearchIcon, Settings as SettingsIcon, X } from 'lucide-react';
import { searchAll, type Item } from '@iadult/shared';
import { useMe } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { itemSubtitle } from './Items';
import { Card, Chip, EmptyState, Header, IconButton, ListRow, Page, fieldCls } from '../components/ui';

const RECENT_KEY = 'iadult.recentSearches';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const loadRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
};

/** Second line of defence: the device store only holds what the server let us see, but hide anything we should not show. */
function visibleToMe(i: Item, userId: string, canSensitive: boolean): boolean {
  const mine = i.ownerId === userId;
  const ok =
    i.visibility === 'household' || mine || (i.visibility === 'shared' && i.sharedWith.some((s) => s.userId === userId));
  if (!ok) return false;
  return !i.sensitive || mine || canSensitive;
}

export function Search() {
  const me = useMe().data;
  const navigate = useNavigate();
  const items = useItems();
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>(loadRecent);

  const visible = useMemo(() => {
    if (!me || !items) return [];
    const canSensitive = me.user.role === 'owner' || !!me.user.canSeeSensitive;
    return items.filter((i) => visibleToMe(i, me.user.id, canSensitive));
  }, [items, me]);
  const allTypes = useMemo(() => [...new Set(visible.map((i) => i.type))].sort(), [visible]);
  const hits = useMemo(() => searchAll(visible, query, { types }), [visible, query, types]);

  // Remember a search once the person stops typing.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || !hits.length) return;
    const t = setTimeout(() => {
      const next = [q, ...loadRecent().filter((r) => r !== q)].slice(0, 6);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      setRecent(next);
    }, 1200);
    return () => clearTimeout(t);
  }, [query, hits.length]);

  const toggle = (t: string) => setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  const searching = query.trim().length > 0;

  return (
    <Page>
      <Header title="Search" subtitle="Everything you can see, even offline" action={<IconButton icon={SettingsIcon} label="Settings" to="/settings" />} />
      <div className="relative">
        <SearchIcon aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-2" />
        <input
          type="search"
          className={`${fieldCls} pl-12`}
          placeholder="Search items, notes, documents"
          aria-label="Search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </div>
      {allTypes.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by type">
          {allTypes.map((t) => (
            <Chip key={t} selected={types.includes(t)} onClick={() => toggle(t)}>
              {cap(t)}
            </Chip>
          ))}
        </div>
      )}
      {!searching && recent.length > 0 && (
        <Card>
          <div className="flex items-center justify-between px-4 pt-3">
            <h2 className="text-sm font-semibold text-ink-2">Recent searches</h2>
            <button
              type="button"
              className="min-h-11 text-sm text-ink-2 underline"
              onClick={() => {
                localStorage.removeItem(RECENT_KEY);
                setRecent([]);
              }}
            >
              Clear
            </button>
          </div>
          <ul>
            {recent.map((r) => (
              <ListRow key={r} title={r} leading={<X aria-hidden className="h-4 w-4 rotate-45 opacity-0" />} onClick={() => setQuery(r)} />
            ))}
          </ul>
        </Card>
      )}
      {searching && hits.length === 0 && (
        <EmptyState title="Nothing found" text="Try fewer or shorter words, or clear the type filters." />
      )}
      {hits.length > 0 && (
        <Card>
          <ul>
            {hits.map(({ item }) => (
              <ListRow
                key={item.id}
                title={item.title}
                subtitle={itemSubtitle(item)}
                done={item.status === 'done'}
                onClick={() => navigate(`/item/${item.id}`)}
              />
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}
