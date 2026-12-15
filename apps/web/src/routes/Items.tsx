import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import type { Item } from '@iadult/shared';
import { useMe, usePeople } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { Avatar, Card, EmptyState, Header, IconButton, ListRow, Page, RoundCheck, Tabs } from '../components/ui';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function itemSubtitle(i: Item, editorName?: string): string {
  const bits: string[] = [cap(i.type)];
  if (i.visibility === 'private') bits.push('Only me');
  if (i.visibility === 'shared') bits.push('Shared');
  if (i.rotation) bits.push('Weekly rotation');
  if (typeof i.data.dueDate === 'string') bits.push(`due ${i.data.dueDate}`);
  if (editorName) bits.push(`edited by ${editorName}`);
  return bits.join(' · ');
}

/** The list of items, read from the on-device store so it works offline. */
export function ItemList({ filterPersonId, type }: { filterPersonId?: string | null; type?: string }) {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const user = useLocalUser();
  const navigate = useNavigate();
  const items = useItems(type);
  const byId = new Map(people.map((p) => [p.id, p]));
  if (!items) return null;
  const rows = items.filter((i) => !filterPersonId || i.assigneeId === filterPersonId);
  if (!rows.length) return <EmptyState title="Nothing here yet" text="Tap the orange plus to add something." />;
  return (
    <Card>
      <ul>
        {rows.map((i) => {
          const who = i.assigneeId ? byId.get(i.assigneeId) : undefined;
          const editor = i.editedBy && i.editedBy !== me?.user.id ? byId.get(i.editedBy) : undefined;
          const canComplete = !!me && me.user.role !== 'viewer' && (me.user.role !== 'member' || i.assigneeId === me.user.id);
          return (
            <ListRow
              key={i.id}
              title={i.title}
              subtitle={itemSubtitle(i, editor?.name)}
              done={i.status === 'done'}
              onClick={() => navigate(`/item/${i.id}`)}
              leading={
                canComplete && i.assigneeId && user ? (
                  <RoundCheck
                    checked={i.status === 'done'}
                    label={`Done: ${i.title}`}
                    onChange={(v) => void updateItem(user, i.id, { status: v ? 'done' : 'open' })}
                  />
                ) : undefined
              }
              trailing={who ? <Avatar initials={who.initials} color={who.color} name={who.name} /> : undefined}
            />
          );
        })}
      </ul>
    </Card>
  );
}

export function Items() {
  const { type } = useParams();
  const navigate = useNavigate();
  const all = useItems();
  const types = [...new Set((all ?? []).map((i) => i.type))].sort();
  const tabs = ['All', ...types.map(cap)];
  return (
    <Page>
      <Header title="Items" subtitle={all ? `${all.length} in your household` : undefined} action={<IconButton icon={Plus} label="Add" to="/add" />} />
      <Link className="block text-base font-semibold text-accent" to="/things">Cars and things →</Link>
      <Tabs
        label="Item types"
        tabs={tabs}
        value={type ? cap(type) : 'All'}
        onChange={(t) => navigate(t === 'All' ? '/items' : `/items/${t.toLowerCase()}`)}
      />
      <ItemList type={type} />
      <p className="text-sm text-ink-2">
        <Link to="/add" className="underline">Add something</Link>
      </p>
    </Page>
  );
}
