import { useState } from 'react';
import { earliestCustomDue, validateFieldValue, withCustomDue, type CustomFieldDef, type Item } from '@iadult/shared';
import { Link } from 'react-router-dom';
import { updateItem, type LocalUser } from '../lib/store/writes';
import { useFieldDefs } from '../lib/store/fieldDefs';
import { useMe } from '../lib/auth';
import { UnlockSheet } from './UnlockSheet';
import { Card, fieldCls } from './ui';

function FieldInput({ def, value, disabled, onSave, revealed, onReveal }: {
  def: CustomFieldDef; value: unknown; disabled: boolean; onSave: (v: unknown) => void; revealed: boolean; onReveal: () => void;
}) {
  const [text, setText] = useState(value == null ? '' : String(value));
  const [error, setError] = useState<string | null>(null);
  const commit = (raw: string) => {
    const v = raw.trim() === '' ? undefined : def.kind === 'number' ? Number(raw) : raw.trim();
    const err = validateFieldValue(def, v);
    setError(err);
    if (!err && v !== value) onSave(v);
  };
  const label = def.label;
  if (def.kind === 'select') {
    return (
      <select className={fieldCls} aria-label={label} disabled={disabled} value={text} onChange={(e) => { setText(e.target.value); commit(e.target.value); }}>
        <option value="">Not set</option>
        {def.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  if (def.kind === 'secret' && !revealed) {
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="text-base tracking-widest" aria-label={`${label} hidden`}>{value ? '••••••••' : 'Not set'}</span>
        <button type="button" className="rounded-full border border-line px-4 py-2 text-sm font-semibold" onClick={onReveal}>Reveal</button>
      </div>
    );
  }
  return (
    <div>
      <input
        className={fieldCls}
        aria-label={label}
        type={def.kind === 'date' ? 'date' : def.kind === 'url' ? 'url' : 'text'}
        inputMode={def.kind === 'number' ? 'decimal' : undefined}
        disabled={disabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => commit(text)}
      />
      {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Custom fields for one item. Shows nothing for people who cannot edit when there are no fields. */
export function CustomFieldsCard({ item, user, canEdit }: { item: Item; user: LocalUser; canEdit: boolean }) {
  const defs = useFieldDefs(item.type);
  const me = useMe().data;
  const [unlocking, setUnlocking] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const canManage = me?.user.role === 'owner' || me?.user.role === 'adult';
  if (defs.length === 0 && !canManage) return null;
  const save = (def: CustomFieldDef, v: unknown) => {
    const custom = { ...item.custom, ...(v === undefined ? {} : { [def.id]: v }) } as Record<string, unknown>;
    if (v === undefined) delete custom[def.id];
    void updateItem(user, item.id, { custom: custom as Item['custom'], data: withCustomDue(item.data, earliestCustomDue(defs, custom)) as Item['data'] });
  };
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Custom fields</h2>
        {canManage && <Link to={`/custom-fields?type=${item.type}`} className="text-sm font-semibold text-accent">Edit fields</Link>}
      </div>
      {defs.length === 0 && <p className="text-sm text-ink-2">No custom fields yet.</p>}
      {defs.map((def) => (
        <label key={def.id} className="block">
          <span className="mb-1 block text-sm text-ink-2">{def.label}</span>
          <FieldInput def={def} value={item.custom[def.id]} disabled={!canEdit} onSave={(v) => save(def, v)} revealed={revealed} onReveal={() => setUnlocking(true)} />
        </label>
      ))}
      {me && <UnlockSheet me={me} open={unlocking} onClose={() => setUnlocking(false)} onUnlocked={() => { setRevealed(true); setUnlocking(false); }} />}
    </Card>
  );
}
