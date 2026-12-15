import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, TriangleAlert } from 'lucide-react';
import { DOC_CATEGORIES, docCategory, docFiles, expiryChip, listAttention, type Attention } from '@iadult/shared';
import { useItems } from '../lib/store/hooks';
import { FilePreview } from '../components/FilePreview';
import { Card, Chip, EmptyState, fieldCls, Header, Page, PrimaryButton, Tabs } from '../components/ui';
import { localToday } from './Today';

function attentionText(a: Attention, today: string): { title: string; sub: string } {
  if (a.reason === 'missing-expiry') return { title: `${a.title} has no expiry date`, sub: 'Add one so you get a reminder' };
  const left = a.daysLeft ?? 0;
  const when = left < 0 ? 'has expired' : left <= 60 ? `expires in ${left} ${left === 1 ? 'day' : 'days'}` : `expires in ${Math.round(left / 30)} months`;
  void today;
  return { title: `${a.title} ${when}`, sub: 'Reminders are set for 90 and 30 days before' };
}

export function Docs() {
  const navigate = useNavigate();
  const items = useItems('document');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('All');
  const today = localToday();
  const attention = useMemo(() => listAttention(items ?? [], today), [items, today]);
  if (!items) return null;
  const needle = q.trim().toLowerCase();
  const shown = items.filter((i) => {
    if (tab !== 'All' && docCategory(i.data) !== tab) return false;
    if (!needle) return true;
    // Notes of sensitive documents are never searched, only their name and tags.
    const hay = [i.title, ...i.tags, i.sensitive ? '' : (i.notes ?? '')].join(' ').toLowerCase();
    return hay.includes(needle);
  });
  const first = attention[0];
  const text = first ? attentionText(first, today) : null;
  return (
    <Page>
      <Header title="Documents" subtitle={`${items.length} saved`} />
      <label className="relative block">
        <span className="sr-only">Search documents</span>
        <Search size={18} strokeWidth={1.8} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-2" />
        <input className={`${fieldCls} rounded-full pl-11`} placeholder="Search documents, tags, notes" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {first && text && (
        <button type="button" onClick={() => navigate(`/item/${first.itemId}`)} className="flex items-center gap-3 rounded-card bg-warn p-4 text-left text-on-warn shadow-card">
          <TriangleAlert size={24} strokeWidth={1.8} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold uppercase tracking-wide">Needs attention{attention.length > 1 ? ` (${attention.length})` : ''}</span>
            <span className="block text-base font-semibold">{text.title}</span>
            <span className="block text-sm">{text.sub}</span>
          </span>
        </button>
      )}

      <Tabs label="Document categories" tabs={['All', ...DOC_CATEGORIES]} value={tab} onChange={setTab} />

      {shown.length === 0 ? (
        <EmptyState title={items.length ? 'No matches' : 'No documents yet'} text={items.length ? 'Try a different search or category.' : 'Scan or upload your first document below.'} />
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {shown.map((i) => {
            const chip = expiryChip(i.data.expiresAt, today);
            const f = docFiles(i.data)[0];
            return (
              <li key={i.id}>
                <Card className="p-3">
                  <button type="button" onClick={() => navigate(`/item/${i.id}`)} className="block w-full text-left">
                    <span className="mb-2 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-page">
                      <FilePreview file={f} sensitive={i.sensitive} />
                    </span>
                    <span className="block truncate text-base font-semibold">{i.title}</span>
                    <span className="mt-1 block min-h-6">
                      {chip && <Chip tone={chip.warn ? 'warn' : 'neutral'}>{chip.text}</Chip>}
                    </span>
                  </button>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <PrimaryButton onClick={() => navigate('/docs/new')}>
        <Plus size={20} strokeWidth={1.8} aria-hidden="true" className="mr-2" />
        Scan or upload document
      </PrimaryButton>
    </Page>
  );
}
