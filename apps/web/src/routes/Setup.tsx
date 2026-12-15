import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useResetSession, useSetupStatus } from '../lib/auth';
import { createPasskey, friendlyPasskeyError, passkeysSupported } from '../lib/passkeys';
import { AVATAR_COLORS } from '../lib/types';
import { Avatar, btnPrimary, btnSecondary, card, inputCls, muted } from '../components/Avatar';
import { RecoveryCodeScreen } from '../components/RecoveryCode';

const initialsOf = (name: string) => {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return (p.length > 1 ? p[0]![0]! + p[p.length - 1]![0]! : name.trim().slice(0, 2)).toUpperCase();
};

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Avatar color" className="flex flex-wrap gap-3">
      {AVATAR_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={`Color ${c}`}
          onClick={() => onChange(c)}
          className={`h-11 w-11 rounded-full ${value === c ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white' : ''}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

/** First-run: Create your household. Also handles an Owner-reset link ("iadult reset-owner"). */
export function Setup() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const status = useSetupStatus();
  const reset = useQuery({
    queryKey: ['reset-status', token],
    enabled: !!token && status.data?.needsSetup === false,
    queryFn: () =>
      api<{ tokenValid: boolean; owners: Array<{ id: string; name: string }> }>('GET', `/setup/reset/status?token=${encodeURIComponent(token)}`),
  });
  const nav = useNavigate();
  const refresh = useResetSession();
  const [householdName, setHouseholdName] = useState('');
  const [name, setName] = useState('');
  const [color, setColor] = useState(AVATAR_COLORS[0]!);
  const [pin, setPin] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');

  if (code) {
    return (
      <RecoveryCodeScreen
        code={code}
        onDone={() => {
          void refresh();
          nav('/', { replace: true });
        }}
      />
    );
  }
  if (status.isPending) return <p>Loading…</p>;

  const isReset = status.data?.needsSetup === false;
  const optional = status.data?.passkeyOptional === true;
  const valid = isReset ? reset.data?.tokenValid : status.data?.needsSetup && !!token;
  if (isReset && reset.isPending) return <p>Loading…</p>;
  if (!token || !valid) {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Setup link needed</h1>
        <p>
          {isReset
            ? 'This reset link has already been used or has expired.'
            : status.data?.needsSetup
              ? 'Open the setup link that the server printed in its window when it started (it works once, for 24 hours).'
              : 'This household is already set up.'}
        </p>
        {!isReset && status.data?.needsSetup && (
          <p className={muted}>Lost it? On the server computer run: iadult reset-setup</p>
        )}
      </section>
    );
  }

  async function submit(e: FormEvent, skipPasskey: boolean) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const base = isReset ? '/setup/reset' : '/setup';
      const start = await api<{ flowId: string; options: unknown }>(
        'POST',
        `${base}/start`,
        isReset
          ? { token, userId: ownerId || reset.data!.owners[0]!.id }
          : { token, householdName, profile: { name, initials: initialsOf(name), color } },
      );
      let response: unknown;
      if (!skipPasskey) response = await createPasskey(start.options);
      const done = await api<{ recoveryCode: string }>('POST', `${base}/${isReset ? 'complete' : 'complete'}`, {
        flowId: start.flowId,
        response,
        skipPasskey,
        pin: pin || undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      setCode(done.recoveryCode);
    } catch (err) {
      setError(err instanceof Error && 'status' in err ? err.message : friendlyPasskeyError(err));
    } finally {
      setBusy(false);
    }
  }

  const pinOk = !pin || /^\d{6,8}$/.test(pin);
  const canGo = (isReset || (householdName.trim() && name.trim())) && pinOk;

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">{isReset ? 'Regain your Owner account' : 'Create your household'}</h1>
      <form className="space-y-5" onSubmit={(e) => void submit(e, false)}>
        {isReset ? (
          <label className="block">
            <span className="mb-1 block font-medium">Which Owner are you?</span>
            <select className={inputCls} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              {reset.data!.owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 block font-medium">Household name</span>
              <input className={inputCls} value={householdName} onChange={(e) => setHouseholdName(e.target.value)} placeholder="The Smiths" />
            </label>
            <label className="block">
              <span className="mb-1 block font-medium">Your name</span>
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
            <div>
              <span className="mb-2 block font-medium">Avatar color</span>
              <div className="mb-3 flex items-center gap-3">
                <Avatar person={{ name: name || 'You', initials: initialsOf(name || '?'), color }} size={48} />
                <span className={muted}>Initials: {initialsOf(name || '?')}</span>
              </div>
              <ColorPicker value={color} onChange={setColor} />
            </div>
          </>
        )}
        <label className="block">
          <span className="mb-1 block font-medium">PIN (optional, 6 to 8 digits)</span>
          <input
            className={inputCls}
            inputMode="numeric"
            type="password"
            autoComplete="new-password"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            aria-describedby="pin-help"
          />
          <span id="pin-help" className={`mt-1 block text-sm ${muted}`}>
            A backup way to sign in if Face ID is not available.
          </span>
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-red-100 p-3 text-red-900 dark:bg-red-950 dark:text-red-100">
            {error}
          </p>
        )}
        <div className={`${card} text-sm`}>
          Next you will create a <strong>passkey</strong>: your phone asks for Face ID or Touch ID. You will then get a
          one-time recovery code.
        </div>
        <button className={btnPrimary} disabled={busy || !canGo || !passkeysSupported()} type="submit">
          {busy ? 'Working…' : 'Create passkey and continue'}
        </button>
        {!passkeysSupported() && <p className={muted}>This browser does not support passkeys.</p>}
        {optional && (
          <button className={btnSecondary} type="button" disabled={busy || !canGo || pin.length < 6} onClick={(e) => void submit(e, true)}>
            Skip the passkey (development only, needs a PIN)
          </button>
        )}
      </form>
    </section>
  );
}
