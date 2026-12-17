import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { isYmd, linkedItems } from '@iadult/shared';
import { useItems } from '../lib/store/hooks';
import { createItem, type LocalUser } from '../lib/store/writes';
import { Card, fieldCls, ListRow, PrimaryButton, SecondaryButton, Sheet } from './ui';

/** Reminders and documents attached to a car or thing. */
export function LinkedItems({ thingId, user, canEdit }: { thingId: string; user: LocalUser; canEdit: boolean }) {
  const nav = useNavigate();
  const all = useItems();
  const rows = linkedItems(all ?? [], thingId);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await createItem(user, { type: 'reminder', title: title.trim(), status: 'open', data: { thingId, ...(isYmd(due) ? { dueDate: due } : {}) }, visibility: 'household', sharedWith: [] });
    setOpen(false); setTitle(''); setDue('');
  };
  return (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold">Reminders and documents</h2>
      {rows.length ? (
        <ul>{rows.map((i) => <ListRow key={i.id} title={i.title} subtitle={`${i.type.charAt(0).toUpperCase()}${i.type.slice(1)}${typeof i.data.dueDate === 'string' ? ` · due ${i.data.dueDate}` : ''}`} onClick={() => nav(`/item/${i.id}`)} />)}</ul>
      ) : <p className="text-sm text-ink-2">Nothing attached yet.</p>}
      {canEdit && (
        <div className="space-y-3">
          <SecondaryButton onClick={() => setOpen(true)}>+ Add reminder</SecondaryButton>
          <SecondaryButton onClick={() => nav(`/docs/new?thing=${thingId}`)}>+ Add document</SecondaryButton>
        </div>
      )}
      <Sheet open={open} title="Add reminder" onClose={() => setOpen(false)}>
        <form className="space-y-3" onSubmit={(e) => void save(e)}>
          <input className={fieldCls} aria-label="Reminder" placeholder="e.g. Replace filter" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className={fieldCls} aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <PrimaryButton type="submit" disabled={!title.trim()}>Save</PrimaryButton>
        </form>
      </Sheet>
    </Card>
  );
}
