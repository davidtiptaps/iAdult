import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useResetSession } from '../lib/auth';
import { createPasskey, friendlyPasskeyError, passkeysSupported } from '../lib/passkeys';
import { AVATAR_COLORS } from '../lib/types';
import { Avatar, btnPrimary, btnSecondary, card, inputCls, muted } from '../components/Avatar';
import { RecoveryCodeScreen } from '../components/RecoveryCode';
import { ColorPicker } from './Setup';

const initialsOf = (name: string) => {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return (p.length > 1 ? p[0]![0]! + p[p.length - 1]![0]! : name.trim().slice(0, 2)).toUpperCase();
};

/** Invite page: Tailscale steps, then create your passkey and recovery code, then a short tour. */
export function Join() {
  const { token = '' } = useParams();
  const nav = useNavigate();
  const refresh = useResetSession();
  const invite = useQuery({
    queryKey: ['invite', token],
    retry: false,
    queryFn: () => api<{ name: string; role: string; householdName: string; passkeyOptional: boolean }>('GET', `/invites/${token}`),
  });
  const [step, setStep] = useState<'tailscale' | 'profile' | 'code' | 'tour'>('tailscale');
  const [name, setName] = useState('');
  const [color, setColor] = useState(AVATAR_COLORS[1]!);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');

  if (invite.isPending) return <p>Loading…</p>;
  if (invite.isError) {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">This invite will not work</h1>
        <p role="alert">{invite.error.message}</p>
      </section>
    );
  }
  const inv = invite.data;
  const shownName = name || inv.name;

  async function submit(e: FormEvent, skipPasskey: boolean) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const profile = { name: shownName, initials: initialsOf(shownName), color };
      const start = await api<{ flowId: string; options: unknown }>('POST', `/invites/${token}/start`, { profile });
      const response = skipPasskey ? undefined : await createPasskey(start.options);
      const done = await api<{ recoveryCode: string }>('POST', `/invites/${token}/accept`, {
        flowId: start.flowId,
        response,
        skipPasskey,
        pin: pin || undefined,
      });
      setCode(done.recoveryCode);
      setStep('code');
    } catch (err) {
      setError(err instanceof Error && 'status' in err ? err.message : friendlyPasskeyError(err));
    } finally {
      setBusy(false);
    }
  }

  if (step === 'code') return <RecoveryCodeScreen code={code} onDone={() => setStep('tour')} />;
  if (step === 'tour') {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Welcome to {inv.householdName}</h1>
        <ul className="list-disc space-y-2 pl-6">
          <li>Everything is shared with the household unless you choose “Only me” on an item.</li>
          <li>Items assigned to you show up on Today, and you get a notice when something is assigned.</li>
          <li>Settings → My profile lets you set quiet hours, add another device and set your PIN.</li>
        </ul>
        <button
          className={btnPrimary}
          onClick={() => {
            void refresh();
            nav('/', { replace: true });
          }}
        >
          Start using iAdult
        </button>
      </section>
    );
  }
  if (step === 'tailscale') {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Join {inv.householdName}</h1>
        <p>
          You are invited as <strong>{inv.name}</strong> ({inv.role}). First, make sure this device can reach the
          household's private network:
        </p>
        <ol className={`${card} list-decimal space-y-2 pl-8`}>
          <li>Install the free <strong>Tailscale</strong> app from the App Store (or tailscale.com).</li>
          <li>Open the Tailscale invite or node share that the Owner sent you and accept it.</li>
          <li>Come back to this page. If you can read it, you are connected.</li>
        </ol>
        <button className={btnPrimary} onClick={() => setStep('profile')}>
          I am connected, continue
        </button>
      </section>
    );
  }
  const pinOk = !pin || /^\d{6,8}$/.test(pin);
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">Create your sign-in</h1>
      <form className="space-y-5" onSubmit={(e) => void submit(e, false)}>
        <label className="block">
          <span className="mb-1 block font-medium">Your name</span>
          <input className={inputCls} value={name} placeholder={inv.name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div>
          <span className="mb-2 block font-medium">Avatar color</span>
          <div className="mb-3">
            <Avatar person={{ name: shownName, initials: initialsOf(shownName), color }} size={48} />
          </div>
          <ColorPicker value={color} onChange={setColor} />
        </div>
        <label className="block">
          <span className="mb-1 block font-medium">PIN (optional, 6 to 8 digits)</span>
          <input className={inputCls} inputMode="numeric" type="password" autoComplete="new-password" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-red-100 p-3 text-red-900 dark:bg-red-950 dark:text-red-100">
            {error}
          </p>
        )}
        <button className={btnPrimary} disabled={busy || !pinOk || !passkeysSupported()} type="submit">
          {busy ? 'Working…' : 'Create passkey and join'}
        </button>
        {inv.passkeyOptional && (
          <button className={btnSecondary} type="button" disabled={busy || pin.length < 6} onClick={(e) => void submit(e, true)}>
            Skip the passkey (development only, needs a PIN)
          </button>
        )}
        <p className={muted}>Your phone will ask for Face ID or Touch ID to create the passkey.</p>
      </form>
    </section>
  );
}
