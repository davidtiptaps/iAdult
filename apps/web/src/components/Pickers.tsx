import { useId, useState } from 'react';
import type { ItemDto, Person, Visibility } from '../lib/types';
import type { Repeat } from '@iadult/shared';
import { fieldCls } from './ui';
import { Avatar, btnPrimary, btnSecondary, muted } from './Avatar';

export interface VisibilityValue {
  visibility: Visibility;
  sharedWith: ItemDto['sharedWith'];
}

/** Small sheet used on every item: Household, Only me, or Choose people. */
export function VisibilitySheet({
  value,
  people,
  meId,
  onChange,
  onClose,
}: {
  value: VisibilityValue;
  people: Person[];
  meId: string;
  onChange: (v: VisibilityValue) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const others = people.filter((p) => p.id !== meId);
  const opt = (v: Visibility, label: string, hint: string) => (
    <label key={v} className="flex min-h-[44px] items-start gap-3 py-2">
      <input
        type="radio"
        name="visibility"
        className="mt-1 h-5 w-5"
        checked={draft.visibility === v}
        onChange={() => setDraft({ ...draft, visibility: v })}
      />
      <span>
        <span className="block font-medium">{label}</span>
        <span className={`block text-sm ${muted}`}>{hint}</span>
      </span>
    </label>
  );
  return (
    <div role="dialog" aria-modal="true" aria-label="Who can see this" className="fixed inset-0 z-20 flex items-end bg-black/40">
      <div className="mx-auto w-full max-w-xl rounded-t-2xl bg-card p-5 text-ink">
        <h2 className="mb-2 text-lg font-semibold">Who can see this?</h2>
        {opt('household', 'Household', 'Everyone in the household')}
        {opt('private', 'Only me', 'Hidden from other people, including the Owner')}
        {opt('shared', 'Choose people', 'Only the people you pick')}
        {draft.visibility === 'shared' && (
          <ul className="mb-2 ml-8 space-y-1">
            {others.map((p) => {
              const cur = draft.sharedWith.find((s) => s.userId === p.id);
              return (
                <li key={p.id} className="flex items-center gap-3">
                  <label className="flex min-h-[44px] flex-1 items-center gap-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={!!cur}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          sharedWith: e.target.checked
                            ? [...draft.sharedWith, { userId: p.id, level: 'view' }]
                            : draft.sharedWith.filter((s) => s.userId !== p.id),
                        })
                      }
                    />
                    <Avatar person={p} size={28} /> {p.name}
                  </label>
                  {cur && (
                    <select
                      aria-label={`${p.name} can`}
                      className="rounded border border-ink-2/50 bg-page p-2 text-ink"
                      value={cur.level}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          sharedWith: draft.sharedWith.map((s) => (s.userId === p.id ? { ...s, level: e.target.value as 'view' | 'edit' } : s)),
                        })
                      }
                    >
                      <option value="view">View</option>
                      <option value="edit">Edit</option>
                    </select>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-3 flex gap-3">
          <button className={btnPrimary} onClick={() => { onChange(draft); onClose(); }}>
            Done
          </button>
          <button className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export interface AssignValue {
  assigneeId: string | null;
  watcherIds: string[];
  rotation: { userIds: string[] } | null;
}

/** Assignee, optional watchers and weekly rotation, for chores and reminders. */
export function AssigneePicker({
  value,
  people,
  onChange,
}: {
  value: AssignValue;
  people: Person[];
  onChange: (v: AssignValue) => void;
}) {
  const id = useId();
  const rotating = !!value.rotation;
  const toggle = (list: string[], uid: string) => (list.includes(uid) ? list.filter((x) => x !== uid) : [...list, uid]);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 font-medium">Who does this?</legend>
      <select
        aria-label="Assignee"
        className={fieldCls}
        disabled={rotating}
        value={value.assigneeId ?? ''}
        onChange={(e) => onChange({ ...value, assigneeId: e.target.value || null })}
      >
        <option value="">Nobody</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      {people.length >= 2 && (
      <label className="flex min-h-[44px] items-center gap-3">
        <input
          type="checkbox"
          className="h-5 w-5"
          checked={rotating}
          onChange={(e) => onChange({ ...value, rotation: e.target.checked ? { userIds: people.slice(0, 2).map((p) => p.id) } : null })}
        />
        Alternate weekly between chosen people
      </label>
      )}
      {rotating && (
        <ul aria-label="Rotation" className="ml-8">
          {people.map((p) => (
            <li key={p.id}>
              <label className="flex min-h-[44px] items-center gap-3">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={value.rotation!.userIds.includes(p.id)}
                  onChange={() => {
                    const next = toggle(value.rotation!.userIds, p.id);
                    onChange({ ...value, rotation: next.length >= 2 ? { userIds: next } : value.rotation });
                  }}
                />
                <Avatar person={p} size={28} /> {p.name}
              </label>
            </li>
          ))}
          <li className={`text-sm ${muted}`}>Pick at least two people.</li>
        </ul>
      )}
      <div id={id}>
        <span className="mb-1 block font-medium">Watchers</span>
        <span className={`mb-2 block text-sm ${muted}`}>They get a quiet notice only when it is overdue.</span>
        <ul className="flex flex-wrap gap-2">
          {people.map((p) => (
            <li key={p.id}>
              <label className="flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-card px-4">
                <input
                  type="checkbox"
                  checked={value.watcherIds.includes(p.id)}
                  onChange={() => onChange({ ...value, watcherIds: toggle(value.watcherIds, p.id) })}
                />
                {p.name}
              </label>
            </li>
          ))}
        </ul>
      </div>
    </fieldset>
  );
}

const REPEATS: { key: string; label: string; value: Repeat | null }[] = [
  { key: 'none', label: "Doesn't repeat", value: null },
  { key: 'd1', label: 'Every day', value: { unit: 'days', n: 1 } },
  { key: 'd7', label: 'Every week', value: { unit: 'days', n: 7 } },
  { key: 'd14', label: 'Every 2 weeks', value: { unit: 'days', n: 14 } },
  { key: 'm1', label: 'Every month', value: { unit: 'months', n: 1 } },
  { key: 'm3', label: 'Every 3 months', value: { unit: 'months', n: 3 } },
  { key: 'm6', label: 'Every 6 months', value: { unit: 'months', n: 6 } },
  { key: 'y1', label: 'Every year', value: { unit: 'years', n: 1 } },
];
const repeatKey = (r: Repeat | null) => REPEATS.find((o) => o.value && r && o.value.unit === r.unit && o.value.n === r.n)?.key ?? (r ? 'custom' : 'none');

/** "Every 2 weeks", "Every 10 days" or "Doesn't repeat", for read views. */
export function repeatLabel(r: Repeat | null | undefined): string {
  if (!r) return "Doesn't repeat";
  return REPEATS.find((o) => o.value && o.value.unit === r.unit && o.value.n === r.n)?.label ?? `Every ${r.n} ${r.unit}`;
}

/** A native select, so iOS shows its own wheel. Repeats count from the day it is marked done. */
export function RepeatPicker({ value, onChange, disabled }: { value: Repeat | null; onChange: (r: Repeat | null) => void; disabled?: boolean }) {
  const key = repeatKey(value);
  return (
    <label className="block">
      <span className="mb-1 block font-medium">Repeat</span>
      <select
        className={fieldCls}
        value={key}
        disabled={disabled}
        onChange={(e) => onChange(REPEATS.find((o) => o.key === e.target.value)?.value ?? null)}
      >
        {key === 'custom' && value && <option value="custom">{`Every ${value.n} ${value.unit}`}</option>}
        {REPEATS.map((o) => (
          <option key={o.key} value={o.key}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
