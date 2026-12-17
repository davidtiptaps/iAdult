import { useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, FileUp } from 'lucide-react';
import { DOC_CATEGORIES } from '@iadult/shared';
import { useMe } from '../lib/auth';
import { photosToPdf, prepareUpload } from '../lib/imaging';
import { createDocument } from '../lib/store/writes';
import { useLocalUser } from '../lib/store/localUser';
import { syncNow } from '../lib/store/sync';
import { Card, fieldCls, Header, Page, PrimaryButton, SecondaryButton, Toggle } from '../components/ui';

export function NewDocument() {
  const nav = useNavigate();
  const thingId = useSearchParams()[0].get('thing') ?? undefined;
  const me = useMe().data;
  const user = useLocalUser();
  const [files, setFiles] = useState<Array<{ blob: Blob; name: string; mime: string }>>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('IDs');
  const [expiresAt, setExpiresAt] = useState('');
  const [sensitive, setSensitive] = useState(false);
  const [onlyMe, setOnlyMe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const canSensitive = me?.user.role === 'owner' || !!me?.user.canSeeSensitive;

  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    const prepared = await Promise.all([...list].map(prepareUpload));
    setFiles((f) => [...f, ...prepared]);
    if (!title) setTitle(prepared[0]!.name.replace(/\.[^.]+$/, ''));
    setBusy(false);
  };
  const photos = files.filter((f) => f.mime.startsWith('image/'));
  const combine = async () => {
    setBusy(true);
    setError('');
    try {
      const pdf = await photosToPdf(photos.map((p) => p.blob), title || photos[0]!.name);
      setFiles((f) => [...f.filter((x) => !x.mime.startsWith('image/')), pdf]);
    } catch {
      setError('Could not combine those photos. Try again with fewer or smaller photos.');
    }
    setBusy(false);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || files.length === 0) return;
    try {
      await createDocument(user, {
        title: title.trim(),
        category,
        expiresAt: expiresAt || undefined,
        sensitive,
        visibility: onlyMe ? 'private' : 'household',
        files,
        ...(thingId ? { thingId } : {}),
      });
      void syncNow();
      nav(thingId ? `/item/${thingId}` : '/docs');
    } catch {
      setError('Could not save the file on this phone. Try again, or choose a smaller file.');
    }
  };
  return (
    <Page>
      <Header title="Add document" subtitle="Saved on your phone, uploaded when online" back />
      <form className="space-y-4" onSubmit={(e) => void save(e)}>
        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <SecondaryButton onClick={() => cam.current?.click()}>
              <Camera size={18} strokeWidth={1.8} aria-hidden="true" className="mr-1.5 shrink-0" /> <span className="whitespace-nowrap">Take photo</span>
            </SecondaryButton>
            <SecondaryButton onClick={() => pick.current?.click()}>
              <FileUp size={18} strokeWidth={1.8} aria-hidden="true" className="mr-1.5 shrink-0" /> <span className="whitespace-nowrap">Choose file</span>
            </SecondaryButton>
          </div>
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo" onChange={(e) => void add(e.target.files)} />
          <input ref={pick} type="file" accept="image/*,application/pdf" multiple hidden aria-label="Choose files" onChange={(e) => void add(e.target.files)} />
          <p className="text-sm text-ink-2" role="status">
            {busy ? 'Preparing…' : files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'} ready: ${files.map((f) => f.name).join(', ')}` : 'No file chosen yet'}
          </p>
          {photos.length > 1 && (
            <SecondaryButton onClick={() => void combine()}>
              Combine {photos.length} photos into one PDF
            </SecondaryButton>
          )}
        </Card>
        <label className="block">
          <span className="mb-1 block font-medium">Name</span>
          <input className={fieldCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Category</span>
          <select className={fieldCls} value={category} onChange={(e) => setCategory(e.target.value)}>
            {DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Expiry date</span>
          <input className={fieldCls} type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          <span className="text-sm text-ink-2">You get reminders 90 and 30 days before.</span>
        </label>
        <Card className="space-y-1">
          <div className="flex items-center justify-between">
            <span>Only me</span>
            <Toggle checked={onlyMe} onChange={setOnlyMe} label="Only me" />
          </div>
          {canSensitive && (
            <div className="flex items-center justify-between">
              <span>Sensitive (encrypted, needs unlock)</span>
              <Toggle checked={sensitive} onChange={setSensitive} label="Sensitive" />
            </div>
          )}
        </Card>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <PrimaryButton type="submit" disabled={!title.trim() || files.length === 0 || busy}>Save document</PrimaryButton>
      </form>
    </Page>
  );
}
