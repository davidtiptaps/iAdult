import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { checklistProgress, completeChore, completeReminder, isYmd, snoozeReminder, stepsOf, toggleChecklistItem, type Item, type Repeat } from '@iadult/shared';
import { useMe } from '../lib/auth';
import { localToday } from './Today';
import { useItem } from '../lib/store/hooks';
import { deleteItem, updateItem } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { repeatLabel, RepeatPicker } from '../components/Pickers';
import { shortDate } from './Items';
import { DocumentSection } from './DocumentSection';
import { ThingDetail } from './ThingDetail';
import { VehicleDetail } from './VehicleDetail';
import { CustomFieldsCard } from '../components/CustomFieldsCard';
import { v7 as uuidv7 } from 'uuid';
import { Card, ConfirmSheet, DarkCard, EmptyState, Facts, fieldCls, Header, Page, PrimaryButton, ProgressBar, RoundCheck, SecondaryButton, Toggle } from '../components/ui';

const VIS: Record<string, string> = { household: 'Everyone in the household', private: 'Only me', shared: 'People I chose' };
const TYPE_NAMES: Record<string, string> = { reminder: 'Reminder', chore: 'Chore', bill: 'Bill', note: 'Note', document: 'Document', checklist: 'Checklist' };

export function ItemDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useMe().data;
  const user = useLocalUser();
  const item = useItem(id);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newStep, setNewStep] = useState('');
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (item) {
      setTitle(item.title);
      setNotes(item.notes ?? '');
      setAmount(typeof item.data.amount === 'number' ? String(item.data.amount) : '');
      setEditing(false);
    }
  }, [item?.id]);
  if (item === undefined) return null;
  if (!item || item.deletedAt || !user) {
    return (
      <Page>
        <Header title="Item" back />
        <EmptyState title="Not found" text="This item was deleted or you cannot see it." />
      </Page>
    );
  }
  const canEdit = me?.user.role === 'owner' || me?.user.role === 'adult' || (me?.user.role === 'member' && item.ownerId === me.user.id);
  if (item.type === 'vehicle') return <VehicleDetail item={item} user={user} canEdit={canEdit} />;
  if (item.type === 'asset') return <ThingDetail item={item} user={user} canEdit={canEdit} />;
  const due = typeof item.data.dueDate === 'string' ? item.data.dueDate : '';
  const stepsCard = (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold">Steps ({checklistProgress(item.data).done}/{checklistProgress(item.data).total})</h2>
      {stepsOf(item.data).length === 0 && <p className="text-sm text-ink-2">No steps yet.</p>}
      <ul className="space-y-1">
        {stepsOf(item.data).map((s) => (
          <li key={s.id} className="flex min-h-11 items-center gap-3">
            <RoundCheck checked={s.done} label={s.text} onChange={() => canEdit && void updateItem(user, item.id, { data: toggleChecklistItem(item.data, s.id) as Item['data'] })} />
            <span className={s.done ? 'line-through opacity-60' : ''}>{s.text}</span>
          </li>
        ))}
      </ul>
      {canEdit && (
        <input
          className={fieldCls}
          aria-label="Add a step"
          placeholder="Add a step, then press Enter"
          value={newStep}
          onChange={(e) => setNewStep(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !newStep.trim()) return;
            void updateItem(user, item.id, { data: { ...item.data, steps: [...stepsOf(item.data), { id: crypto.randomUUID(), text: newStep.trim(), done: false }] } as unknown as Item['data'] });
            setNewStep('');
          }}
        />
      )}
    </Card>
  );
  if (item.type === 'checklist' && !editing) {
    const cp = checklistProgress(item.data);
    return (
      <Page>
        <Header title="Checklist" subtitle={due ? `Due ${due}` : undefined} back />
        <DarkCard className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{item.title}</h2>
            <span className="text-sm opacity-80">{cp.done} / {cp.total}</span>
          </div>
          <ProgressBar value={cp.total ? cp.done / cp.total : 0} label={`${item.title} progress`} tone="accent" />
          <p className="text-sm opacity-90">{cp.next ? `Next: ${cp.next.text}` : 'All steps done'}</p>
          <ul>
            {stepsOf(item.data).map((s) => (
              <li key={s.id} className="flex min-h-11 items-center gap-3">
                <RoundCheck onDark checked={s.done} label={s.text} onChange={() => canEdit && void updateItem(user, item.id, { data: toggleChecklistItem(item.data, s.id) as Item['data'] })} />
                <span className={s.done ? 'line-through opacity-60' : ''}>{s.text}</span>
              </li>
            ))}
          </ul>
          {canEdit && (
            <input
              className={fieldCls}
              aria-label="Add a step"
              placeholder="Add a step, then press Enter"
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !newStep.trim()) return;
                void updateItem(user, item.id, { data: { ...item.data, steps: [...stepsOf(item.data), { id: crypto.randomUUID(), text: newStep.trim(), done: false }] } as unknown as Item['data'] });
                setNewStep('');
              }}
            />
          )}
        </DarkCard>
        {canEdit && <SecondaryButton onClick={() => setEditing(true)}>Edit name, due date and more</SecondaryButton>}
      </Page>
    );
  }
  const actionsCard = item.type !== 'document' && isYmd(item.data.dueDate) && item.status !== 'done' && (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold">{item.type === 'chore' ? 'Chore' : 'Reminder'}</h2>
          <PrimaryButton
            onClick={() => {
              if (item.type === 'chore') {
                // Chores keep their completion history and rotation, like ticking them on the Chores page.
                const patch = completeChore(item, { by: user.id, at: Date.now(), today: localToday(), id: uuidv7() });
                void updateItem(user, item.id, { data: patch.data as Item['data'], assigneeId: patch.assigneeId, status: patch.status });
              } else void updateItem(user, item.id, completeReminder(item.data, localToday()) as Partial<Item>);
            }}
          >
            Mark done
          </PrimaryButton>
          <div className="flex items-center gap-3">
            <span className="shrink-0 text-sm text-ink-2">Snooze</span>
            <SecondaryButton onClick={() => void updateItem(user, item.id, { data: snoozeReminder(item.data, localToday(), 1) as Item['data'] })}>1 day</SecondaryButton>
            <SecondaryButton onClick={() => void updateItem(user, item.id, { data: snoozeReminder(item.data, localToday(), 7) as Item['data'] })}>1 week</SecondaryButton>
          </div>
        </Card>
      );
  const repeat = (item.data.repeat as Repeat | undefined) ?? null;
  const room = typeof item.data.room === 'string' ? item.data.room : '';
  if (!editing) {
    const facts: Array<[string, React.ReactNode]> = [
      ['Status', item.status === 'done' ? 'Done' : ''],
      ['Amount', item.type === 'bill' && typeof item.data.amount === 'number' ? item.data.amount.toFixed(2) : ''],
      ['Due', item.type !== 'document' && due ? shortDate(due) : ''],
      ['Repeats', item.type !== 'document' && due && repeat ? repeatLabel(repeat) : ''],
      ['Room', item.type === 'chore' ? room : ''],
      ['Pinned to Today', item.pinned ? 'Yes' : ''],
    ];
    const hasFacts = facts.some(([, v]) => v);
    return (
      <Page>
        <Header title={item.title} subtitle={`${TYPE_NAMES[item.type] ?? item.type} · ${VIS[item.visibility] ?? item.visibility}`} back />
        {(hasFacts || item.notes || item.type !== 'document') && (
          <Card className="space-y-3">
            <Facts rows={facts} />
            {item.notes ? <p className="whitespace-pre-wrap">{item.notes}</p> : null}
            {!hasFacts && !item.notes && <p className="text-sm text-ink-2">No details yet.</p>}
          </Card>
        )}
        {actionsCard}
        {item.type === 'document' && <DocumentSection item={item} user={user} canEdit={canEdit} editing={false} />}
        <CustomFieldsCard item={item} user={user} canEdit={canEdit} readOnly />
        {canEdit && <SecondaryButton onClick={() => setEditing(true)}>Edit</SecondaryButton>}
      </Page>
    );
  }
  return (
    <Page>
      <Header
        title={item.title}
        subtitle={`${TYPE_NAMES[item.type] ?? item.type} · ${VIS[item.visibility] ?? item.visibility}`}
        back
      />
      <Card className="space-y-4">
        <label className="block">
          <span className="mb-1 block font-medium">Name</span>
          <input
            className={fieldCls}
            value={title}
            disabled={!canEdit}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== item.title && void updateItem(user, item.id, { title: title.trim() })}
          />
        </label>
        {item.type === 'bill' && (
          <label className="block">
            <span className="mb-1 block font-medium">Amount</span>
            <input
              className={fieldCls}
              inputMode="decimal"
              placeholder="e.g. 45.00"
              value={amount}
              disabled={!canEdit}
              onChange={(e) => setAmount(e.target.value)}
              onBlur={() => {
                const rest = Object.fromEntries(Object.entries(item.data).filter(([k]) => k !== 'amount'));
                const n = Number(amount.replace(',', '.'));
                if (amount.trim() === '') { if (item.data.amount !== undefined) void updateItem(user, item.id, { data: rest }); }
                else if (Number.isFinite(n) && n >= 0 && n !== item.data.amount) void updateItem(user, item.id, { data: { ...rest, amount: n } });
              }}
            />
          </label>
        )}
        {item.type !== 'document' && (
        <label className="block">
          <span className="mb-1 block font-medium">Due date</span>
          <input
            className={fieldCls}
            type="date"
            value={due}
            disabled={!canEdit}
            onChange={(e) => {
              const rest = Object.fromEntries(Object.entries(item.data).filter(([k]) => k !== 'dueDate'));
              void updateItem(user, item.id, { data: e.target.value ? { ...rest, dueDate: e.target.value } : rest });
            }}
          />
        </label>
        )}
        {item.type !== 'document' && due && (
          <RepeatPicker
            value={(item.data.repeat as Repeat | undefined) ?? null}
            disabled={!canEdit}
            onChange={(r) => {
              const rest = Object.fromEntries(Object.entries(item.data).filter(([k]) => k !== 'repeat'));
              void updateItem(user, item.id, { data: r ? { ...rest, repeat: { unit: r.unit, n: r.n } } : rest });
            }}
          />
        )}
        <label className="block">
          <span className="mb-1 block font-medium">Notes</span>
          <textarea
            className={`${fieldCls} min-h-24`}
            value={notes}
            disabled={!canEdit}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (item.notes ?? '') && void updateItem(user, item.id, { notes: notes || null })}
          />
        </label>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <RoundCheck checked={item.status === 'done'} label="Done" onChange={(v) => void updateItem(user, item.id, { status: v ? 'done' : 'open' })} />
            Done
          </span>
          <span className="flex items-center gap-2">
            Pin to Today
            <Toggle checked={item.pinned} label="Pin to Today" onChange={(v) => void updateItem(user, item.id, { pinned: v })} />
          </span>
        </div>
      </Card>
      {item.type === 'checklist' && stepsCard}
      {item.type === 'document' && <DocumentSection item={item} user={user} canEdit={canEdit} editing />}
      <CustomFieldsCard item={item} user={user} canEdit={canEdit} />
      <PrimaryButton onClick={() => setEditing(false)}>{item.type === 'checklist' ? 'Back to checklist' : 'Done editing'}</PrimaryButton>
      {canEdit && (
        <SecondaryButton danger onClick={() => setConfirmDelete(true)}>
          Delete this item
        </SecondaryButton>
      )}
      <ConfirmSheet
        open={confirmDelete}
        title="Delete this item?"
        text={`"${item.title}" will be removed for everyone in the household.`}
        confirmLabel="Delete item"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteItem(user, item.id);
          navigate(item.type === 'chore' ? '/chores' : '/home');
        }}
      />
    </Page>
  );
}
