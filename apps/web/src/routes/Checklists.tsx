import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { checklistProgress, stepsOf, toggleChecklistItem, type Item } from '@iadult/shared';
import { useMe } from '../lib/auth';
import { useItems } from '../lib/store/hooks';
import { deleteItem, updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { ConfirmSheet, DarkCard, EmptyState, Header, Page, ProgressBar, RoundCheck } from '../components/ui';

/** All checklists, each in the dark card with tickable steps (moved here from the Chores page). */
export function Checklists() {
  const me = useMe().data;
  const user = useLocalUser();
  const nav = useNavigate();
  const lists = useItems('checklist');
  const [deleteListId, setDeleteListId] = useState<string | null>(null);
  const canEdit = !!me && me.user.role !== 'viewer';
  if (!lists) return null;
  const activeLists = lists.filter((l) => !l.archivedAt);
  return (
    <Page>
      <Header title="Checklists" subtitle={`${activeLists.length} ${activeLists.length === 1 ? 'list' : 'lists'}`} back />
      {!activeLists.length && <EmptyState title="No checklists yet" text="Tap the orange plus to make one." />}
      {activeLists.map((list) => {
        const cp = checklistProgress(list.data);
        return (
          <DarkCard key={list.id} className="space-y-2">
            <div className="flex items-center justify-between">
              <button type="button" className="min-h-11 text-left text-lg font-semibold" onClick={() => nav(`/item/${list.id}`)}>{list.title}</button>
              <span className="text-sm opacity-80">{cp.done} / {cp.total}</span>
            </div>
            <ProgressBar value={cp.total ? cp.done / cp.total : 0} label={`${list.title} progress`} tone="accent" />
            <p className="text-sm opacity-90">{cp.next ? `Next: ${cp.next.text}` : 'All steps done'}</p>
            <ul>
              {stepsOf(list.data).map((s) => (
                <li key={s.id} className="flex min-h-11 items-center gap-3">
                  <RoundCheck onDark checked={s.done} label={s.text} onChange={() => user && canEdit && void updateItem(user, list.id, { data: toggleChecklistItem(list.data, s.id) as Item['data'] })} />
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
      <ConfirmSheet
        open={!!deleteListId}
        title="Delete this checklist?"
        text="It will be removed for everyone in the household."
        confirmLabel="Delete checklist"
        onCancel={() => setDeleteListId(null)}
        onConfirm={() => { if (user && deleteListId) void deleteItem(user, deleteListId); setDeleteListId(null); }}
      />
    </Page>
  );
}
