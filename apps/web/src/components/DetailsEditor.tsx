import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Item } from '@iadult/shared';
import { deleteItem, updateItem, type LocalUser } from '../lib/store/writes';
import { Card, ConfirmSheet, fieldCls, SecondaryButton } from './ui';

export interface DetailField {
  key: string;
  label: string;
  type?: 'text' | 'date' | 'select' | 'textarea';
  options?: readonly string[];
  inputMode?: 'numeric' | 'text';
}

/** One edit card: the name, then text/date/choice fields stored in item.data. Each field saves when you leave it. */
export function DetailsEditor({
  item,
  user,
  fields,
  canEdit,
  fix = (d) => d,
}: {
  item: Item;
  user: LocalUser;
  fields: DetailField[];
  canEdit: boolean;
  /** Recomputes derived values (such as dueDate) before saving. */
  fix?: (data: Record<string, unknown>) => Record<string, unknown>;
}) {
  const [title, setTitle] = useState(item.title);
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, item.data[f.key] == null ? '' : String(item.data[f.key])])),
  );
  const saveField = (key: string, raw: string) => {
    const v = raw.trim();
    const cur = item.data[key] == null ? '' : String(item.data[key]);
    if (v === cur) return;
    const rest = Object.fromEntries(Object.entries(item.data).filter(([k]) => k !== key));
    void updateItem(user, item.id, { data: fix(v ? { ...rest, [key]: v } : rest) as Item['data'] });
  };
  return (
    <Card className="space-y-4">
      <label className="block">
        <span className="mb-1 block font-medium">Name</span>
        <input
          className={fieldCls}
          value={title}
          disabled={!canEdit}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title.trim() !== item.title && void updateItem(user, item.id, { title: title.trim() })}
        />
      </label>
      {fields.map((f) => (
        <label key={f.key} className="block">
          <span className="mb-1 block font-medium">{f.label}</span>
          {f.type === 'select' ? (
            <select
              className={fieldCls}
              value={vals[f.key]}
              disabled={!canEdit}
              onChange={(e) => {
                setVals({ ...vals, [f.key]: e.target.value });
                saveField(f.key, e.target.value);
              }}
            >
              {(f.options ?? []).map((o) => <option key={o}>{o}</option>)}
            </select>
          ) : f.type === 'textarea' ? (
            <textarea
              className={`${fieldCls} min-h-24`}
              value={vals[f.key]}
              disabled={!canEdit}
              onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}
              onBlur={() => saveField(f.key, vals[f.key] ?? '')}
            />
          ) : (
            <input
              className={fieldCls}
              type={f.type === 'date' ? 'date' : 'text'}
              inputMode={f.inputMode}
              value={vals[f.key]}
              disabled={!canEdit}
              onChange={(e) => {
                setVals({ ...vals, [f.key]: e.target.value });
                if (f.type === 'date') saveField(f.key, e.target.value);
              }}
              onBlur={() => f.type !== 'date' && saveField(f.key, vals[f.key] ?? '')}
            />
          )}
        </label>
      ))}
    </Card>
  );
}

/** "Delete this item" with a confirm sheet; goes to `after` once deleted. */
export function DeleteItemButton({ item, user, after }: { item: Item; user: LocalUser; after: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SecondaryButton danger onClick={() => setOpen(true)}>Delete this item</SecondaryButton>
      <ConfirmSheet
        open={open}
        title="Delete this item?"
        text={`"${item.title}" will be removed for everyone in the household.`}
        confirmLabel="Delete item"
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          void deleteItem(user, item.id);
          navigate(after);
        }}
      />
    </>
  );
}
