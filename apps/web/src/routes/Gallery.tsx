import { useState } from 'react';
import { Car, FileText, Droplets, Settings as Cog, GripVertical, Bell, Home as HomeIcon } from 'lucide-react';
import {
  AvatarStack, BottomBar, Card, Chip, DarkCard, EmptyState, FieldRow, Header, HeroCard, IconButton,
  ListRow, Page, ProgressBar, RoundCheck, Sheet, SyncIndicator, Tabs, Tile, Toast, Toggle, TypePicker,
} from '../components/ui';

const people = [
  { initials: 'D', color: '#2a6fd6', name: 'David' },
  { initials: 'A', color: '#c0392b', name: 'Alex' },
];

function Samples() {
  const [tab, setTab] = useState('All');
  const [on, setOn] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [kind, setKind] = useState<'reminder' | 'document'>('reminder');
  return (
    <Page>
      <Header title="Hi David" subtitle="3 things need you this week" action={<IconButton icon={Cog} label="Settings" />} />
      <div className="grid grid-cols-2 gap-3">
        <HeroCard>
          <p className="text-sm opacity-80">Next up</p>
          <p className="text-lg font-semibold">Oil change</p>
          <p className="mb-2 text-sm">In 12 days</p>
          <ProgressBar value={0.6} label="Oil change progress" />
        </HeroCard>
        <Card>
          <p className="text-sm text-ink-2">Expiring</p>
          <p className="text-lg font-semibold">3 docs</p>
          <Chip tone="warn">Passport, 5 months</Chip>
        </Card>
      </div>
      <Tabs label="Categories" tabs={['All', 'Car', 'Home', 'Money', 'Documents']} value={tab} onChange={setTab} />
      <div className="grid grid-cols-2 gap-3">
        <Tile icon={Car} title="Oil change" subtitle="Every 6 mo" enabled={on} onToggle={setOn} pinned />
        <Tile icon={Droplets} title="Water filter" subtitle="Replace in 2 months" enabled={on} onToggle={setOn} />
      </div>
      <Card>
        <ul>
          <ListRow title="Take out recycling" subtitle="Weekly, tonight" leading={<RoundCheck checked={false} onChange={() => undefined} label="Take out recycling" />} />
          <ListRow title="Water plants" subtitle="Done today" done leading={<RoundCheck checked onChange={() => undefined} label="Water plants" />} />
          <FieldRow label="Tire size" type="Text" handle={<GripVertical size={18} aria-hidden="true" />} />
        </ul>
      </Card>
      <DarkCard>
        <p className="font-semibold">Seasonal checklist</p>
        <p className="text-sm text-on-dark-2">3 / 6</p>
        <Toggle checked={on} onChange={setOn} label="Dark card switch" onDark />
      </DarkCard>
      <div className="flex items-center justify-between">
        <AvatarStack people={people} />
        <SyncIndicator state="synced" />
        <button type="button" className="min-h-11 text-sm underline" onClick={() => setSheet(true)}>Open sheet</button>
      </div>
      <TypePicker label="Type" value={kind} onChange={setKind} options={[{ value: 'reminder', label: 'Reminder', icon: Bell }, { value: 'document', label: 'Document', icon: FileText }]} />
      <EmptyState title="Nothing here yet" text="Add your first item." />
      <Sheet open={sheet} title="Add" onClose={() => setSheet(false)}><p>Sheet content</p></Sheet>
      <Toast message="Saved" />
      <p className="flex items-center gap-2 text-sm text-ink-2"><HomeIcon size={16} strokeWidth={1.8} aria-hidden="true" /> end of gallery</p>
    </Page>
  );
}

export function Gallery() {
  return (
    <>
      <div className="grid gap-px md:grid-cols-2">
        {(['light', 'dark'] as const).map((t) => (
          <section key={t} data-theme={t} aria-label={`${t} theme`} className="min-h-dvh bg-page text-ink">
            <Samples />
          </section>
        ))}
      </div>
      <BottomBar />
    </>
  );
}
