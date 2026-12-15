import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useMe, usePeople } from '../lib/auth';
import type { ItemDto } from '../lib/types';
import { Avatar, card, muted } from '../components/Avatar';

export function ItemList({ filterPersonId }: { filterPersonId?: string | null }) {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const qc = useQueryClient();
  const items = useQuery({ queryKey: ['items'], queryFn: () => api<ItemDto[]>('GET', '/items') });
  const complete = useMutation({
    mutationFn: (v: { id: string; done: boolean }) => api('POST', `/items/${v.id}/complete`, { done: v.done }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['items'] }),
  });
  const byId = new Map(people.map((p) => [p.id, p]));
  const rows = (items.data ?? []).filter((i) => !filterPersonId || i.assigneeId === filterPersonId);
  if (items.isPending) return <p>Loading…</p>;
  if (!rows.length) return <p className={`mt-2 ${muted}`}>Nothing here yet.</p>;
  return (
    <ul className="mt-3 space-y-2">
      {rows.map((i) => {
        const who = i.assigneeId ? byId.get(i.assigneeId) : undefined;
        const editor = i.editedBy && i.editedBy !== me?.user.id ? byId.get(i.editedBy) : undefined;
        const canComplete = me && me.user.role !== 'viewer' && (me.user.role !== 'member' || i.assigneeId === me.user.id);
        return (
          <li key={i.id} className={`${card} flex items-center gap-3`}>
            {canComplete && i.assigneeId && (
              <input
                type="checkbox"
                className="h-6 w-6"
                aria-label={`Done: ${i.title}`}
                checked={i.status === 'done'}
                onChange={(e) => complete.mutate({ id: i.id, done: e.target.checked })}
              />
            )}
            <div className="min-w-0 flex-1">
              <p className={`font-medium ${i.status === 'done' ? 'line-through' : ''}`}>{i.title}</p>
              <p className={`text-sm ${muted}`}>
                {i.type}
                {i.visibility === 'private' && ' · Only me'}
                {i.visibility === 'shared' && ' · Shared'}
                {i.rotation && ' · Weekly rotation'}
                {typeof i.data.dueDate === 'string' && ` · due ${i.data.dueDate}`}
                {editor && ` · edited by ${editor.name}`}
              </p>
            </div>
            {who && <Avatar person={who} size={32} />}
          </li>
        );
      })}
    </ul>
  );
}

export function Items() {
  return (
    <section>
      <h1 className="text-2xl font-semibold">Items</h1>
      <ItemList />
    </section>
  );
}
