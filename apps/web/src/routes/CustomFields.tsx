import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CUSTOM_FIELD_KINDS, CUSTOM_FIELD_LABEL, FIELD_TEMPLATE_TYPE, entriesToApply, fieldDefData, reorderIds, templateEntries, type CustomFieldKind,
} from '@iadult/shared';
import { useMe } from '../lib/auth';
import { useLocalUser } from '../lib/store/localUser';
import { useFieldDefs, useFieldTemplates } from '../lib/store/fieldDefs';
import { createItem, deleteItem, updateItem } from '../lib/store/writes';
import { Card, Chip, EmptyState, fieldCls, Header, ListRow, Page, PrimaryButton, SecondaryButton, Tabs } from '../components/ui';

const ENTITIES: Record<string, string> = { vehicle: 'Vehicle', document: 'Document', chore: 'Chore', bill: 'Bill', reminder: 'Reminder' };
const LEAD_DAYS = [7, 14, 30, 60];

export function CustomFields() {
  const me = useMe().data;
  const user = useLocalUser();
  const [params, setParams] = useSearchParams();
  const entity = ENTITIES[params.get('type') ?? ''] ? params.get('type')! : 'vehicle';
  const defs = useFieldDefs(entity);
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<CustomFieldKind>('text');
  const [choices, setChoices] = useState('');
  const [remind, setRemind] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [required, setRequired] = useState(false);
  const [tplName, setTplName] = useState('');
  const templates = useFieldTemplates();
  const allowed = me?.user.role === 'owner' || me?.user.role === 'adult';

  if (!user || !me) return null;
  if (!allowed) {
    return (
      <Page>
        <Header title="Custom fields" back />
        <EmptyState title="Owners and adults only" text="Ask an adult in your household to change custom fields." />
      </Page>
    );
  }

  const options = choices.split(',').map((s) => s.trim()).filter(Boolean);
  const canAdd = label.trim().length > 0 && (kind !== 'select' || options.length >= 2);
  const add = () => {
    void createItem(user, {
      type: 'fielddef',
      title: label.trim(),
      data: fieldDefData({ entityType: entity, kind, order: defs.length, options: kind === 'select' ? options : [], required, remindDaysBefore: kind === 'date' ? remind : null }) as never,
    });
    setLabel(''); setChoices(''); setRemind(null); setKind('text'); setRequired(false);
  };
  const saveTemplate = () => {
    void createItem(user, { type: FIELD_TEMPLATE_TYPE, title: tplName.trim(), data: { entries: templateEntries(defs) } as never });
    setTplName('');
  };
  const applyTemplate = (entries: ReturnType<typeof templateEntries>) => {
    entriesToApply(entries, defs).forEach((e, i) => {
      void createItem(user, { type: 'fielddef', title: e.label, data: fieldDefData({ entityType: entity, kind: e.kind, order: defs.length + i, options: e.options, required: e.required, remindDaysBefore: e.remindDaysBefore }) as never });
    });
  };
  const patchDef = (d: (typeof defs)[number], patch: Partial<typeof d>) => void updateItem(user, d.id, { data: { ...fieldDefData({ ...d, ...patch }) } as never });
  const move = (i: number, to: number) => {
    const ids = reorderIds(defs.map((d) => d.id), i, to);
    ids.forEach((id, order) => {
      const d = defs.find((x) => x.id === id)!;
      if (d.order !== order) void updateItem(user, id, { data: { ...fieldDefData({ ...d, order }) } as never });
    });
  };

  return (
    <Page>
      <Header title="Custom fields" subtitle="Add your own details to each kind of item" back />
      <Tabs label="Item type" tabs={Object.values(ENTITIES)} value={ENTITIES[entity]!} onChange={(t) => setParams({ type: Object.keys(ENTITIES).find((k) => ENTITIES[k] === t)! })} />
      <Card>
        {defs.length === 0 ? <p className="text-sm text-ink-2">No custom fields for {ENTITIES[entity]!.toLowerCase()}s yet.</p> : (
          <ul aria-label="Fields">
            {defs.map((d, i) => (
              <ListRow
                key={d.id}
                title={d.label}
                subtitle={[d.required ? 'Required' : '', d.remindDaysBefore != null ? `Reminds ${d.remindDaysBefore} days before` : ''].filter(Boolean).join(' · ') || undefined}
                trailing={
                  <span className="flex items-center gap-2">
                    <Chip>{CUSTOM_FIELD_LABEL[d.kind]}</Chip>
                    <button type="button" aria-label={`Move ${d.label} up`} disabled={i === 0} className="min-h-11 px-2 disabled:opacity-30" onClick={() => move(i, i - 1)}>↑</button>
                    <button type="button" aria-label={`Move ${d.label} down`} disabled={i === defs.length - 1} className="min-h-11 px-2 disabled:opacity-30" onClick={() => move(i, i + 1)}>↓</button>
                    <button type="button" aria-label={`${d.required ? 'Make optional' : 'Make required'}: ${d.label}`} className="min-h-11 px-2 text-sm" onClick={() => patchDef(d, { required: !d.required })}>{d.required ? 'Optional' : 'Required'}</button>
                    <button type="button" aria-label={`Archive ${d.label}`} className="min-h-11 px-2 text-sm" onClick={() => void updateItem(user, d.id, { archivedAt: new Date().toISOString() })}>Archive</button>
                    <button type="button" aria-label={`Delete ${d.label}`} className="min-h-11 px-2 text-danger" onClick={() => setConfirmId(d.id)}>Delete</button>
                  </span>
                }
              />
            ))}
          </ul>
        )}
        {confirmId && (
          <div role="alertdialog" aria-label="Confirm delete" className="mt-3 space-y-2 border-t border-line pt-3">
            <p className="text-sm">Delete this field? Values saved on items stop showing.</p>
            <div className="flex gap-2">
              <SecondaryButton danger onClick={() => { void deleteItem(user, confirmId); setConfirmId(null); }}>Delete field</SecondaryButton>
              <SecondaryButton onClick={() => setConfirmId(null)}>Keep it</SecondaryButton>
            </div>
          </div>
        )}
      </Card>
      <Card className="space-y-3">
        <h2 className="text-base font-semibold">New field</h2>
        <input className={fieldCls} aria-label="Field name" placeholder="Field name" value={label} onChange={(e) => setLabel(e.target.value)} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Field type">
          {CUSTOM_FIELD_KINDS.map((k) => <Chip key={k} selected={kind === k} onClick={() => setKind(k)}>{CUSTOM_FIELD_LABEL[k]}</Chip>)}
        </div>
        {kind === 'select' && <input className={fieldCls} aria-label="Choices" placeholder="Choices, separated by commas" value={choices} onChange={(e) => setChoices(e.target.value)} />}
        {kind === 'date' && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Remind me before this date">
            <span className="text-sm text-ink-2">Remind me before</span>
            {LEAD_DAYS.map((n) => <Chip key={n} selected={remind === n} onClick={() => setRemind(remind === n ? null : n)}>{n} days</Chip>)}
          </div>
        )}
        <div className="flex items-center gap-2"><Chip selected={required} onClick={() => setRequired(!required)}>Required</Chip></div>
        <PrimaryButton disabled={!canAdd} onClick={add}>Add field</PrimaryButton>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-base font-semibold">Templates</h2>
        {templates.length === 0 && <p className="text-sm text-ink-2">Save these fields as a template to reuse them on another kind of item.</p>}
        {templates.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-2">
            <span className="text-sm">{t.name} ({t.entries.length})</span>
            <SecondaryButton onClick={() => applyTemplate(t.entries)}>Apply to {ENTITIES[entity]!.toLowerCase()}</SecondaryButton>
          </div>
        ))}
        {defs.length > 0 && (
          <div className="flex gap-2">
            <input className={fieldCls} aria-label="Template name" placeholder="Template name" value={tplName} onChange={(e) => setTplName(e.target.value)} />
            <PrimaryButton disabled={!tplName.trim()} onClick={saveTemplate}>Save as template</PrimaryButton>
          </div>
        )}
      </Card>
    </Page>
  );
}
