import { useEffect, useState } from 'react';
import { isKeptOffline, setKeepOffline } from '../lib/store/offlineFiles';
import { Toggle } from './ui';

/** A "Keep offline" switch for one uploaded file: saves a copy on this phone so it opens without a connection. */
export function KeepOffline({ fileId }: { fileId: string }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void isKeptOffline(fileId).then(setOn);
  }, [fileId]);
  return (
    <li className="pb-2 pl-1">
      <div className="flex items-center justify-between text-sm text-ink-2">
        <span>Keep offline</span>
        <Toggle
          checked={on}
          label="Keep offline"
          onChange={(v) => {
            setError('');
            void setKeepOffline(fileId, v).then((ok) => (ok ? setOn(v) : setError('Could not save it. Check your connection.')));
          }}
        />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </li>
  );
}
