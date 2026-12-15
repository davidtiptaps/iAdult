import { useEffect, useState } from 'react';
import { FileText, Lock } from 'lucide-react';
import type { FileMeta } from '@iadult/shared';
import { store } from '../lib/store/db';

/** A small preview: the picture itself for photos, an icon for PDFs and locked documents. */
export function FilePreview({ file, sensitive }: { file?: FileMeta; sensitive: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!file || sensitive || !file.mime.startsWith('image/')) return;
    if (file.id.startsWith('tmp-')) {
      let made: string | null = null;
      void store().pendingFiles.get(file.id).then((p) => {
        if (p) {
          made = URL.createObjectURL(new Blob([p.data], { type: p.mime }));
          setUrl(made);
        }
      });
      return () => {
        if (made) URL.revokeObjectURL(made);
      };
    }
    // The small server-made thumbnail; if it fails (offline, not an image the server can shrink) fall back to the icon.
    setFailed(false);
    setUrl(`/api/files/${file.id}/thumb`);
  }, [file, sensitive]);
  if (url && !failed) return <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="size-full object-cover" />;
  const Icon = sensitive ? Lock : FileText;
  return <Icon size={28} strokeWidth={1.8} className="text-ink-2" aria-hidden="true" />;
}
