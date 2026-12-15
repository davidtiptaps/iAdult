import { useEffect, useState, type ReactNode } from 'react';
import { closeStore, openStore } from '../lib/store/db';
import { startAutoSync } from '../lib/store/sync';

/** Opens the on-device store for the signed-in person and keeps it in sync. Children render only once it is open. */
export function StoreProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    openStore(userId);
    setReady(true);
    const stop = startAutoSync();
    return () => {
      stop();
      setReady(false);
      closeStore();
    };
  }, [userId]);
  return ready ? <>{children}</> : null;
}
