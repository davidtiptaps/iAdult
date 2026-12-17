import { Fragment, useRef, useState } from 'react';
import { KeepOffline } from '../components/KeepOffline';
import { offlineBlob } from '../lib/store/offlineFiles';
import { ExternalLink, FileText, RefreshCw } from 'lucide-react';
import type { Item } from '@iadult/shared';
import { docFiles, expiryChip } from '@iadult/shared';
import { apiFetch } from '../lib/api';
import { useMe } from '../lib/auth';
import { prepareUpload } from '../lib/imaging';
import { renewDocumentLocal, updateItem, type LocalUser } from '../lib/store/writes';
import { syncNow } from '../lib/store/sync';
import { store } from '../lib/store/db';
import { FilePreview } from '../components/FilePreview';
import { UnlockSheet } from '../components/UnlockSheet';
import { Card, Chip, Facts, fieldCls, ListRow, PrimaryButton, SecondaryButton, Sheet } from '../components/ui';
import { localToday } from './Today';
import { shortDate } from './Items';

/** Files, expiry and renewal for a document item. */
export function DocumentSection({ item, user, canEdit, editing = true }: { item: Item; user: LocalUser; canEdit: boolean; editing?: boolean }) {
  const me = useMe().data;
  const files = docFiles(item.data);
  const expiresAt = typeof item.data.expiresAt === 'string' ? item.data.expiresAt : '';
  const chip = expiryChip(expiresAt, localToday());
  const [unlock, setUnlock] = useState<null | (() => void)>(null);
  const [renew, setRenew] = useState(false);
  const [newExpiry, setNewExpiry] = useState('');
  const [newFile, setNewFile] = useState<{ blob: Blob; name: string; mime: string } | null>(null);
  const [message, setMessage] = useState('');
  const picker = useRef<HTMLInputElement>(null);

  /** Opens a file in a new tab. Sensitive ones ask for Face ID or the PIN first when the server says locked. */
  const open = async (fileId: string, retry = true): Promise<void> => {
    if (fileId.startsWith('tmp-')) {
      const p = await store().pendingFiles.get(fileId);
      if (p) window.open(URL.createObjectURL(new Blob([p.data], { type: p.mime })), '_blank');
      return;
    }
    const kept = await offlineBlob(fileId);
    if (kept) {
      window.open(URL.createObjectURL(kept), '_blank');
      return;
    }
    const res = await apiFetch(`/api/files/${fileId}`);
    if (res.status === 403 && retry) {
      setUnlock(() => () => void open(fileId, false));
      return;
    }
    if (!res.ok) {
      setMessage('That file is not available right now.');
      return;
    }
    window.open(URL.createObjectURL(await res.blob()), '_blank');
  };

  return (
    <>
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Files</h2>
          {item.sensitive && <Chip>Sensitive</Chip>}
        </div>
        {files.length === 0 ? (
          <p className="text-sm text-ink-2">No files attached.</p>
        ) : (
          <ul>
            {files.map((f) => (
              <Fragment key={f.id}>
              <ListRow
                title={f.name}
                subtitle={f.id.startsWith('tmp-') ? 'Waiting to upload' : `${Math.max(1, Math.round(f.size / 1024))} KB`}
                onClick={() => void open(f.id)}
                leading={
                  <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-page">
                    <FilePreview file={f} sensitive={item.sensitive} />
                  </span>
                }
                trailing={<ExternalLink size={18} strokeWidth={1.8} className="text-ink-2" aria-hidden="true" />}
              />
              {!item.sensitive && !f.id.startsWith('tmp-') && <KeepOffline fileId={f.id} />}
              </Fragment>
            ))}
          </ul>
        )}
        {message && <p role="alert" className="text-sm text-danger">{message}</p>}
      </Card>

      <Card className="space-y-3">
        {editing ? (
        <label className="block">
            <span className="mb-1 block text-sm text-ink-2">Expiry date</span>
            <input
              className={fieldCls}
              type="date"
              value={expiresAt}
              disabled={!canEdit}
              onChange={(e) => {
                const rest = Object.fromEntries(Object.entries(item.data).filter(([k]) => k !== 'expiresAt'));
                void updateItem(user, item.id, { data: e.target.value ? { ...rest, expiresAt: e.target.value } : rest });
              }}
            />
          </label>
        ) : (
          <Facts rows={[['Expires', expiresAt ? shortDate(expiresAt) : 'No expiry date']]} />
        )}
        {chip && <Chip tone={chip.warn ? 'warn' : 'neutral'}>{chip.text}</Chip>}
        {canEdit && (
          <SecondaryButton onClick={() => setRenew(true)}>
            <RefreshCw size={18} strokeWidth={1.8} aria-hidden="true" className="mr-2" /> Renew this document
          </SecondaryButton>
        )}
      </Card>

      <Sheet open={renew} title="Renew document" onClose={() => setRenew(false)}>
        <div className="space-y-3">
          <p className="text-sm text-ink-2">The current files are kept as history and the reminders restart from the new expiry date.</p>
          <SecondaryButton onClick={() => picker.current?.click()}>
            <FileText size={18} strokeWidth={1.8} aria-hidden="true" className="mr-2" /> {newFile ? newFile.name : 'Choose the new file'}
          </SecondaryButton>
          <input ref={picker} type="file" accept="image/*,application/pdf" hidden aria-label="New file" onChange={(e) => e.target.files?.[0] && void prepareUpload(e.target.files[0]).then(setNewFile)} />
          <label className="block">
            <span className="mb-1 block text-sm text-ink-2">New expiry date</span>
            <input className={fieldCls} type="date" value={newExpiry} onChange={(e) => setNewExpiry(e.target.value)} />
          </label>
          <PrimaryButton
            disabled={!newFile || !newExpiry}
            onClick={() => {
              if (!newFile) return;
              void renewDocumentLocal(user, item, { files: [newFile], expiresAt: newExpiry }, localToday()).then(() => {
                void syncNow();
                setRenew(false);
                setNewFile(null);
                setNewExpiry('');
              });
            }}
          >
            Renew
          </PrimaryButton>
        </div>
      </Sheet>

      {me && (
        <UnlockSheet
          me={me}
          open={!!unlock}
          onClose={() => setUnlock(null)}
          onUnlocked={() => {
            const go = unlock;
            setUnlock(null);
            go?.();
          }}
        />
      )}
    </>
  );
}
