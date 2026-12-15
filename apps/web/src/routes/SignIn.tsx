import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { useResetSession } from '../lib/auth';
import { friendlyPasskeyError, passkeysSupported, signInWithPasskey } from '../lib/passkeys';
import { Avatar, btnPrimary, btnSecondary, inputCls, muted } from '../components/Avatar';
import { RecoveryCodeScreen } from '../components/RecoveryCode';

interface PersonLite {
  id: string;
  name: string;
  initials: string;
  color: string;
  hasPin: boolean;
}

export function SignIn() {
  const people = useQuery({ queryKey: ['people'], queryFn: () => api<PersonLite[]>('GET', '/auth/people') });
  const refresh = useResetSession();
  const [mode, setMode] = useState<'start' | 'pin' | 'recover'>('start');
  const [who, setWho] = useState<PersonLite | null>(null);
  const [pin, setPin] = useState('');
  const [recovery, setRecovery] = useState('');
  const [trust, setTrust] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCode, setNewCode] = useState('');

  async function run(fn: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error && 'status' in e ? e.message : friendlyPasskeyError(e));
    } finally {
      setBusy(false);
    }
  }

  if (newCode) return <RecoveryCodeScreen code={newCode} onDone={() => void refresh()} />;

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      {error && (
        <p role="alert" className="rounded-lg bg-red-100 p-3 text-red-900 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      )}
      {mode === 'start' && (
        <>
          <button
            className={btnPrimary}
            disabled={busy || !passkeysSupported()}
            onClick={() => void run(async () => { await signInWithPasskey(); await refresh(); })}
          >
            Sign in with passkey
          </button>
          <p className={muted}>Or choose who you are to use your PIN or recovery code:</p>
          <ul className="grid grid-cols-3 gap-3">
            {people.data?.map((p) => (
              <li key={p.id}>
                <button
                  className="flex w-full flex-col items-center gap-1 rounded-xl border border-slate-300 p-3 dark:border-slate-700"
                  onClick={() => { setWho(p); setMode('pin'); setError(''); }}
                >
                  <Avatar person={p} size={44} />
                  <span className="text-sm">{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {mode !== 'start' && who && (
        <form
          className="space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void run(async () => {
              if (mode === 'pin') {
                await api('POST', '/auth/pin', { userId: who.id, pin, trust });
                await refresh();
              } else {
                const r = await api<{ newRecoveryCode: string }>('POST', '/auth/recover', { userId: who.id, code: recovery });
                setNewCode(r.newRecoveryCode);
              }
            });
          }}
        >
          <p className="flex items-center gap-3 text-lg">
            <Avatar person={who} size={40} /> {who.name}
          </p>
          {mode === 'pin' ? (
            <label className="block">
              <span className="mb-1 block font-medium">PIN</span>
              <input className={inputCls} type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} autoFocus />
            </label>
          ) : (
            <label className="block">
              <span className="mb-1 block font-medium">Recovery code</span>
              <input className={inputCls} value={recovery} onChange={(e) => setRecovery(e.target.value)} autoComplete="off" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autoFocus />
            </label>
          )}
          {mode === 'pin' && (
            <label className="flex items-center gap-3">
              <input type="checkbox" className="h-6 w-6" checked={trust} onChange={(e) => setTrust(e.target.checked)} />
              Trust this device (stay signed in 30 days)
            </label>
          )}
          <button className={btnPrimary} type="submit" disabled={busy}>
            {mode === 'pin' ? 'Sign in' : 'Use recovery code'}
          </button>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={btnSecondary} onClick={() => { setMode(mode === 'pin' ? 'recover' : 'pin'); setError(''); }}>
              {mode === 'pin' ? 'Lost your devices? Use recovery code' : 'Use PIN instead'}
            </button>
            <button type="button" className={btnSecondary} onClick={() => { setMode('start'); setWho(null); setError(''); }}>
              Back
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
