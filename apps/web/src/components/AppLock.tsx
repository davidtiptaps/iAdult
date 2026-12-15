import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { friendlyPasskeyError, passkeysSupported, signInWithPasskey } from '../lib/passkeys';
import type { Me } from '../lib/types';
import { Avatar, btnPrimary, btnSecondary, inputCls } from './Avatar';

/** After the idle time, asks for Face ID (passkey) or the PIN again. Sensitive documents ask every time. */
export function AppLock({ me, children }: { me: Me; children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const last = useRef(Date.now());
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const touch = () => { last.current = Date.now(); };
    const check = () => {
      if (Date.now() - last.current > me.user.appLockMinutes * 60_000) setLocked(true);
    };
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(check, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(t);
    };
  }, [me.user.appLockMinutes]);
  const unlock = () => { last.current = Date.now(); setLocked(false); setPin(''); setError(''); };
  if (!locked) return <>{children}</>;
  return (
    <section className="space-y-4" aria-label="App locked">
      <h1 className="text-2xl font-semibold">Locked</h1>
      <p className="flex items-center gap-3"><Avatar person={me.user} /> {me.user.name}</p>
      {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
      {passkeysSupported() && (
        <button className={btnPrimary} onClick={() => void signInWithPasskey().then(unlock).catch((e) => setError(friendlyPasskeyError(e)))}>
          Unlock with Face ID
        </button>
      )}
      {me.user.hasPin && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void api('POST', '/auth/pin', { userId: me.user.id, pin }).then(unlock).catch((er: Error) => setError(er.message)); }}>
          <input className={inputCls} type="password" inputMode="numeric" aria-label="PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          <button className={btnSecondary} type="submit">Unlock with PIN</button>
        </form>
      )}
    </section>
  );
}
