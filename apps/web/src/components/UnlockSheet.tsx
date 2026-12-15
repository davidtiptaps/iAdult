import { useState } from 'react';
import { api } from '../lib/api';
import { friendlyPasskeyError, passkeysSupported, signInWithPasskey } from '../lib/passkeys';
import type { Me } from '../lib/types';
import { fieldCls, PrimaryButton, SecondaryButton, Sheet } from './ui';

/** Sensitive documents ask for Face ID or the PIN each time (the server keeps the unlock for one minute). */
export function UnlockSheet({ me, open, onClose, onUnlocked }: { me: Me; open: boolean; onClose: () => void; onUnlocked: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const done = () => {
    setPin('');
    setError('');
    onUnlocked();
  };
  return (
    <Sheet open={open} title="Unlock to open" onClose={onClose}>
      <div className="space-y-3">
        {error && <p role="alert" className="text-danger">{error}</p>}
        {passkeysSupported() && (
          <PrimaryButton onClick={() => void signInWithPasskey().then(done).catch((e) => setError(friendlyPasskeyError(e)))}>Unlock with Face ID</PrimaryButton>
        )}
        {me.user.hasPin && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void api('POST', '/auth/pin', { userId: me.user.id, pin }).then(done).catch((er: Error) => setError(er.message));
            }}
          >
            <input className={fieldCls} type="password" inputMode="numeric" aria-label="PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
            <SecondaryButton type="submit">Unlock with PIN</SecondaryButton>
          </form>
        )}
      </div>
    </Sheet>
  );
}
