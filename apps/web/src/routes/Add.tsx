import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useMe, usePeople } from '../lib/auth';
import type { ItemDto } from '../lib/types';
import { btnPrimary, btnSecondary, inputCls, muted } from '../components/Avatar';
import { AssigneePicker, VisibilitySheet, type AssignValue, type VisibilityValue } from '../components/Pickers';

export function Add() {
  const me = useMe().data;
  const people = usePeople().data ?? [];
  const nav = useNavigate();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [type, setType] = useState('chore');
  const [due, setDue] = useState('');
  const [vis, setVis] = useState<VisibilityValue>({ visibility: 'household', sharedWith: [] });
  const [assign, setAssign] = useState<AssignValue>({ assigneeId: null, watcherIds: [], rotation: null });
  const [sheet, setSheet] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      api<ItemDto>('POST', '/items', {
        type,
        title,
        status: 'open',
        data: due ? { dueDate: due } : {},
        ...vis,
        ...assign,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['items'] });
      nav('/items');
    },
  });
  if (me?.user.role === 'viewer') {
    return (
      <section>
        <h1 className="text-2xl font-semibold">Add</h1>
        <p className={`mt-2 ${muted}`}>You have view-only access, so you cannot add things.</p>
      </section>
    );
  }
  const visLabel = vis.visibility === 'household' ? 'Household' : vis.visibility === 'private' ? 'Only me' : `${vis.sharedWith.length} chosen`;
  return (
    <section>
      <h1 className="text-2xl font-semibold">Add</h1>
      <form
        className="mt-4 space-y-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <label className="block">
          <span className="mb-1 block font-medium">What is it?</span>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Kind</span>
          <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="chore">Chore</option>
            <option value="reminder">Reminder</option>
            <option value="task">Task</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Due date</span>
          <input className={inputCls} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <button type="button" className={btnSecondary} onClick={() => setSheet(true)}>
          Who can see: {visLabel}
        </button>
        <AssigneePicker value={assign} people={people} onChange={setAssign} />
        {save.isError && <p role="alert" className="text-red-700 dark:text-red-300">{save.error.message}</p>}
        <button className={btnPrimary} disabled={!title.trim() || save.isPending} type="submit">
          Save
        </button>
      </form>
      {sheet && me && <VisibilitySheet value={vis} people={people} meId={me.user.id} onChange={setVis} onClose={() => setSheet(false)} />}
    </section>
  );
}
