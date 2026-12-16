import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Bell, ChevronLeft, ChevronRight, Info, ListPlus, Palette, RefreshCw, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import { api, fetchHealth, fetchHealthInfo } from '../lib/api';
import { usePendingCount, useSyncState } from '../lib/store/hooks';
import { useHousehold, useMe, usePeople, useResetSession } from '../lib/auth';
import { createPasskey, friendlyPasskeyError, passkeysSupported } from '../lib/passkeys';
import { AVATAR_COLORS, ROLE_LABEL, type Person, type Prefs, type Role } from '../lib/types';
import { Avatar, btnDanger, btnPrimary, btnSecondary, card, inputCls, muted } from '../components/Avatar';
import { ColorPicker } from './Setup';
import { ConfirmSheet } from '../components/ui';
import { getTheme, setTheme, type ThemeChoice } from '../lib/theme';
import { APP_VERSION, applyUpdate, checkForUpdate, useUpdateState } from '../lib/update';

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

function UpdateApp() {
  const { available, checking, lastChecked, newVersion } = useUpdateState();
  return (
    <div className="space-y-2">
      <button className={available ? btnPrimary : btnSecondary} disabled={checking} onClick={available ? applyUpdate : () => void checkForUpdate()}>
        {available ? (newVersion ? `Update to ${newVersion}` : 'Update app now') : checking ? 'Checking…' : 'Check for updates'}
      </button>
      <p className={muted}>
        {available ? 'A new version is ready. Updating reloads the app.' : lastChecked ? 'You have the latest version.' : 'Fetches the newest version of the app.'}
      </p>
    </div>
  );
}

function LayoutDiag() {
  const probe = useRef<HTMLDivElement>(null);
  const [t, setT] = useState('');
  useEffect(() => {
    const run = () => {
      const cs = probe.current ? getComputedStyle(probe.current) : null;
      const nav = document.querySelector('nav[aria-label="Main"]');
      const r = nav?.getBoundingClientRect();
      const ncs = nav ? getComputedStyle(nav) : null;
      const vv = window.visualViewport;
      const f = (n?: number) => (n == null ? '?' : String(Math.round(n * 10) / 10));
      setT(
        [
          `inner ${window.innerWidth}x${window.innerHeight}  visual ${f(vv?.width)}x${f(vv?.height)} top ${f(vv?.offsetTop)}`,
          `screen ${screen.width}x${screen.height}  avail ${screen.availWidth}x${screen.availHeight}  dpr ${window.devicePixelRatio}`,
          `inset top ${cs?.paddingTop}  bottom ${cs?.paddingBottom}`,
          `standalone ${String((navigator as unknown as { standalone?: boolean }).standalone)}  scrollY ${f(window.scrollY)}`,
          r ? `bar top ${f(r.top)} bottom ${f(r.bottom)} height ${f(r.height)} padB ${ncs?.paddingBottom}` : 'bar: none',
        ].join('\n'),
      );
    };
    run();
    window.addEventListener('resize', run);
    const id = window.setInterval(run, 1000);
    return () => {
      window.removeEventListener('resize', run);
      window.clearInterval(id);
    };
  }, []);
  return (
    <div>
      <div ref={probe} aria-hidden="true" style={{ position: 'absolute', visibility: 'hidden', paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} />
      <pre className="whitespace-pre-wrap text-xs text-ink-2">{t}</pre>
    </div>
  );
}

function ThemePicker() {
  const [choice, setChoice] = useState<ThemeChoice>(getTheme());
  return (
    <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-2">
      {THEMES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="radio"
          aria-checked={choice === t.value}
          className={choice === t.value ? btnPrimary : btnSecondary}
          onClick={() => { setTheme(t.value); setChoice(t.value); }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'never');

const SYNC_LABEL = { synced: 'Up to date', syncing: 'Syncing…', offline: 'Offline, changes are saved on this phone' } as const;

export function SyncAndBackups() {
  const sync = useSyncState();
  const pending = usePendingCount();
  const { data } = useQuery({ queryKey: ['health-info'], queryFn: fetchHealthInfo, refetchInterval: 60_000 });
  const mb = data?.lastBackupBytes ? ` (${(data.lastBackupBytes / 1_048_576).toFixed(1)} MB)` : '';
  return (
    <div className="space-y-1" data-testid="sync-backups">
      <p>Sync: {SYNC_LABEL[sync]}</p>
      <p>{pending === 0 ? 'No changes waiting to upload.' : `${pending} change${pending === 1 ? '' : 's'} waiting to upload.`}</p>
      <p>Last backup: {data ? (data.lastBackupAt ? `${when(data.lastBackupAt)}${mb}` : 'none yet') : 'unknown while offline'}</p>
      {data?.warnings.map((w) => <p key={w} className="text-danger" role="alert">{w}</p>)}
    </div>
  );
}

export function About() {
  const { data } = useQuery({ queryKey: ['health-info'], queryFn: fetchHealthInfo });
  return (
    <div className="space-y-1">
      <p className="font-medium">iAdult {APP_VERSION}</p>
      <p className={muted}>Server version: {data?.version ?? 'unknown'}</p>
      <LayoutDiag />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${card} space-y-4`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function ErrorLine({ error }: { error: unknown }) {
  return error ? <p role="alert" className="text-danger">{(error as Error).message}</p> : null;
}

/** Turns on push for this device. Needs the installed Home Screen app and the server's key. */
async function enablePush(): Promise<string> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'Push is not available in this browser. On iPhone, add iAdult to the Home Screen first.';
  const { publicKey } = await api<{ publicKey: string | null }>('GET', '/me/push-key');
  if (!publicKey) return 'The server has no push key yet.';
  if ((await Notification.requestPermission()) !== 'granted') return 'Notifications were not allowed.';
  const reg = await navigator.serviceWorker.ready;
  const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));
  const key = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await api('PUT', '/me/push', { subscription: sub.toJSON() });
  return 'Notifications are on for this device.';
}

type ProfilePart = 'profile' | 'security' | 'notifications' | 'appearance' | 'sync' | 'about';

function Profile({ part }: { part: ProfilePart }) {
  const me = useMe().data!;
  const qc = useQueryClient();
  const reset = useResetSession();
  const [name, setName] = useState(me.user.name);
  const [color, setColor] = useState(me.user.color);
  const [lock, setLock] = useState(String(me.user.appLockMinutes));
  const [msg, setMsg] = useState('');
  const [pin, setPin] = useState('');
  const [curPin, setCurPin] = useState('');
  const [confirmOut, setConfirmOut] = useState<null | { id?: string; thisDevice: boolean }>(null);
  const prefs = useQuery({ queryKey: ['prefs'], queryFn: () => api<Prefs>('GET', '/me/prefs') });
  const devices = useQuery({
    queryKey: ['my-devices'],
    queryFn: () => api<Array<{ id: string; label: string; lastSeenAt: string; thisDevice: boolean }>>('GET', '/me/devices'),
  });
  const saveProfile = useMutation({
    mutationFn: () => api('PATCH', '/me', { name, color, initials: name.trim().slice(0, 2).toUpperCase(), appLockMinutes: Number(lock) }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const savePrefs = useMutation({
    mutationFn: (p: Partial<Prefs>) => api('PATCH', '/me/prefs', p),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['prefs'] }),
  });
  const signOutDevice = useMutation({
    mutationFn: (id: string) => api('DELETE', `/me/devices/${id}`),
    onSuccess: () => qc.invalidateQueries(),
  });
  const setPinM = useMutation({
    mutationFn: () => api('POST', '/me/pin', { pin, currentPin: curPin || undefined }),
    onSuccess: () => { setMsg('PIN saved.'); setPin(''); setCurPin(''); },
  });
  const addPasskey = useMutation({
    mutationFn: async () => {
      const s = await api<{ flowId: string; options: unknown }>('POST', '/auth/passkey/register/options', {});
      const response = await createPasskey(s.options);
      await api('POST', '/auth/passkey/register/verify', { flowId: s.flowId, response });
    },
    onSuccess: () => setMsg('Passkey added on this device.'),
    onError: (e) => setMsg(friendlyPasskeyError(e)),
  });
  const p = prefs.data;
  const profileSec = (
      <Section title="My profile">
        <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); saveProfile.mutate(); }}>
          <label className="block">
            <span className="mb-1 block font-medium">Name</span>
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div>
            <span className="mb-2 block font-medium">Avatar color</span>
            <ColorPicker value={color || AVATAR_COLORS[0]!} onChange={setColor} />
          </div>
          <label className="block">
            <span className="mb-1 block font-medium">Lock the app after (minutes idle)</span>
            <select className={inputCls} value={lock} onChange={(e) => setLock(e.target.value)}>
              {[1, 5, 15, 30, 60].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <button className={btnPrimary} type="submit" disabled={saveProfile.isPending}>Save profile</button>
          <ErrorLine error={saveProfile.error} />
        </form>
      </Section>

  );
  const appearanceSec = (
      <Section title="Appearance">
        <ThemePicker />
        <p className={muted}>System follows your phone's light or dark setting.</p>
      </Section>

  );
  const syncSec = (
      <Section title="Sync and backups">
        <SyncAndBackups />
      </Section>

  );
  const appSec = (
      <Section title="App">
        <About />
        <UpdateApp />
      </Section>
  );
  const notifSec = (
      <Section title="Notifications">
        {p && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm">Quiet hours from</span>
                <input className={inputCls} type="time" value={p.quietHoursStart} onChange={(e) => savePrefs.mutate({ quietHoursStart: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm">until</span>
                <input className={inputCls} type="time" value={p.quietHoursEnd} onChange={(e) => savePrefs.mutate({ quietHoursEnd: e.target.value })} />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm">Daily digest time</span>
              <input className={inputCls} type="time" value={p.digestTime} onChange={(e) => savePrefs.mutate({ digestTime: e.target.value })} />
            </label>
            <fieldset>
              <legend className="mb-1 font-medium">Notify me about</legend>
              {[['assigned', 'Things assigned to me'], ['overdue', 'Overdue items'], ['security', 'New sign-ins'], ['digest', 'Daily digest']].map(([k, label]) => (
                <label key={k} className="flex min-h-[44px] items-center gap-3">
                  <input type="checkbox" className="h-5 w-5" checked={p.categories[k!] !== false} onChange={(e) => savePrefs.mutate({ categories: { [k!]: e.target.checked } })} />
                  {label}
                </label>
              ))}
            </fieldset>
          </>
        )}
        <button className={btnSecondary} onClick={() => void enablePush().then(setMsg).catch((e: Error) => setMsg(e.message))}>
          Turn on notifications on this device
        </button>
      </Section>

  );
  const signinSec = (
      <Section title="Sign-in and app lock">
        <p className={muted}>{me.user.hasPin ? 'You have a PIN.' : 'You have no PIN yet.'}</p>
        <div className="grid gap-3">
          {me.user.hasPin && <input className={inputCls} type="password" inputMode="numeric" aria-label="Current PIN" placeholder="Current PIN" value={curPin} onChange={(e) => setCurPin(e.target.value)} />}
          <input className={inputCls} type="password" inputMode="numeric" aria-label="New PIN" placeholder="New PIN (6 to 8 digits)" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          <button className={btnSecondary} disabled={pin.length < 6 || setPinM.isPending} onClick={() => setPinM.mutate()}>Save PIN</button>
          <ErrorLine error={setPinM.error} />
        </div>
        <button className={btnSecondary} disabled={!passkeysSupported() || addPasskey.isPending} onClick={() => addPasskey.mutate()}>
          Add a passkey on this device
        </button>
        {msg && <p role="status">{msg}</p>}
      </Section>

  );
  const devicesSec = (
      <Section title="My devices">
        <ul className="space-y-2">
          {devices.data?.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3">
              <span>
                {d.label} {d.thisDevice && <strong>(This device)</strong>}
                <span className={`block text-sm ${muted}`}>Last seen {when(d.lastSeenAt)}</span>
              </span>
              <button className={btnSecondary} onClick={() => setConfirmOut({ id: d.id, thisDevice: d.thisDevice })}>Sign out</button>
            </li>
          ))}
        </ul>
      </Section>

  );
  if (part === 'appearance') return appearanceSec;
  if (part === 'notifications') return <>{notifSec}{msg && <p role="status">{msg}</p>}</>;
  if (part === 'sync') return syncSec;
  if (part === 'about') return appSec;
  if (part === 'profile') return profileSec;
  return (
    <>
      {signinSec}
      {devicesSec}
      <button className={btnSecondary} onClick={() => setConfirmOut({ thisDevice: true })}>
        Sign out of this device
      </button>
      <ConfirmSheet
        open={!!confirmOut}
        title="Sign out?"
        text={confirmOut?.id && !confirmOut.thisDevice ? 'That device will need to sign in again.' : 'You will need to sign in again on this device.'}
        confirmLabel="Sign out"
        onCancel={() => setConfirmOut(null)}
        onConfirm={() => {
          const c = confirmOut;
          setConfirmOut(null);
          if (!c) return;
          if (c.id) signOutDevice.mutate(c.id, { onSuccess: () => { if (c.thisDevice) void reset(); } });
          else void api('POST', '/auth/logout', {}).then(() => reset());
        }}
      />
    </>
  );
}

function Members() {
  const me = useMe().data!;
  const people = usePeople();
  const hh = useHousehold().data;
  const qc = useQueryClient();
  const isOwner = me.user.role === 'owner';
  const [inviting, setInviting] = useState(false);
  const [iname, setIname] = useState('');
  const [irole, setIrole] = useState<Exclude<Role, 'owner'>>('adult');
  const [created, setCreated] = useState<{ url: string; qrSvg: string } | null>(null);
  const [edit, setEdit] = useState<Person | null>(null);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const invites = useQuery({
    queryKey: ['invites'],
    enabled: isOwner,
    queryFn: () => api<Array<{ id: string; name: string; role: string; status: string }>>('GET', '/invites'),
  });
  const create = useMutation({
    mutationFn: () => api<{ url: string; qrSvg: string }>('POST', '/invites', { name: iname, role: irole }),
    onSuccess: (r) => { setCreated(r); void qc.invalidateQueries({ queryKey: ['invites'] }); },
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api('DELETE', `/invites/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invites'] }),
  });
  const patchUser = useMutation({
    mutationFn: (v: { id: string; body: Record<string, unknown> }) => api('PATCH', `/users/${v.id}`, v.body),
    onSuccess: () => { setEdit(null); void qc.invalidateQueries(); },
  });
  const patchHh = useMutation({
    mutationFn: (b: Record<string, unknown>) => api('PATCH', '/household', b),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <>
      <Section title="Household">
        {hh && (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-sm">Household name</span>
              <input className={inputCls} disabled={!isOwner} defaultValue={hh.name} onBlur={(e) => e.target.value !== hh.name && patchHh.mutate({ name: e.target.value })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm">Timezone</span>
              <input className={inputCls} disabled={!isOwner} defaultValue={hh.timezone ?? ''} onBlur={(e) => patchHh.mutate({ timezone: e.target.value || null })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm">Distance</span>
                <select className={inputCls} disabled={!isOwner} value={hh.units} onChange={(e) => patchHh.mutate({ units: e.target.value })}>
                  <option value="miles">Miles</option>
                  <option value="km">Kilometres</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm">Currency</span>
                <input className={inputCls} disabled={!isOwner} defaultValue={hh.currency} maxLength={3} onBlur={(e) => /^[A-Za-z]{3}$/.test(e.target.value) && patchHh.mutate({ currency: e.target.value.toUpperCase() })} />
              </label>
            </div>
            <ErrorLine error={patchHh.error} />
          </div>
        )}
      </Section>

      <Section title="People">
        <ul className="space-y-3">
          {people.data?.map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <Avatar person={p} size={40} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{p.name}{p.status === 'deactivated' && ' (deactivated)'}</p>
                <p className={`text-sm ${muted}`}>
                  <span className="rounded-full bg-page px-2 py-0.5 text-ink">{ROLE_LABEL[p.role]}</span>{' '}
                  last seen {when(p.lastSeenAt)}
                </p>
              </div>
              {isOwner && p.id !== me.user.id && <button className={btnSecondary} onClick={() => setEdit(p)}>Manage</button>}
            </li>
          ))}
        </ul>
        {isOwner && <button className={btnPrimary} onClick={() => { setInviting(true); setCreated(null); }}>Add person</button>}
        {isOwner && !!invites.data?.length && (
          <div>
            <h3 className="mb-1 font-medium">Invites</h3>
            <ul className="space-y-2">
              {invites.data.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3">
                  <span>{i.name} ({i.role}) <span className="rounded-full bg-warn-chip px-2 text-on-warn-chip">{i.status === 'pending' ? 'Pending' : i.status}</span></span>
                  {i.status === 'pending' && <button className={btnSecondary} onClick={() => setRevokeId(i.id)}>Revoke</button>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <ConfirmSheet
        open={!!revokeId}
        title="Revoke this invite?"
        text="The link stops working."
        confirmLabel="Revoke invite"
        onCancel={() => setRevokeId(null)}
        onConfirm={() => { if (revokeId) revoke.mutate(revokeId); setRevokeId(null); }}
      />

      {inviting && (
        <div role="dialog" aria-modal="true" aria-label="Invite person" className="fixed inset-0 z-20 flex items-end bg-black/40">
          <div className="mx-auto max-h-[90dvh] w-full max-w-xl space-y-4 overflow-auto rounded-t-2xl bg-card p-5 text-ink">
            <h2 className="text-lg font-semibold">Invite person</h2>
            {!created ? (
              <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate(); }}>
                <label className="block">
                  <span className="mb-1 block font-medium">Their name</span>
                  <input className={inputCls} value={iname} onChange={(e) => setIname(e.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-1 block font-medium">Role</span>
                  <select className={inputCls} value={irole} onChange={(e) => setIrole(e.target.value as typeof irole)}>
                    <option value="adult">Adult: full partner, no people or server management</option>
                    <option value="member">Member: sees what is shared, handles their own tasks</option>
                    <option value="viewer">Viewer: read-only</option>
                  </select>
                </label>
                <ErrorLine error={create.error} />
                <div className="flex gap-3">
                  <button className={btnPrimary} disabled={!iname.trim() || create.isPending} type="submit">Create invite</button>
                  <button type="button" className={btnSecondary} onClick={() => setInviting(false)}>Cancel</button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <p>Send {iname} this link. It works once and expires in 72 hours. They also need Tailscale access first.</p>
                <p className={`${card} select-all break-all text-sm`} data-testid="invite-url">{created.url}</p>
                <div className="mx-auto h-48 w-48 bg-white p-2" aria-label="QR code for the invite" dangerouslySetInnerHTML={{ __html: created.qrSvg }} />
                <button className={btnPrimary} onClick={() => setInviting(false)}>Done</button>
              </div>
            )}
          </div>
        </div>
      )}

      {edit && (
        <div role="dialog" aria-modal="true" aria-label={`Manage ${edit.name}`} className="fixed inset-0 z-20 flex items-end bg-black/40">
          <div className="mx-auto w-full max-w-xl space-y-4 rounded-t-2xl bg-card p-5 text-ink">
            <h2 className="text-lg font-semibold">Manage {edit.name}</h2>
            <label className="block">
              <span className="mb-1 block font-medium">Role</span>
              <select className={inputCls} value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })}>
                {(['owner', 'adult', 'member', 'viewer'] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </label>
            <label className="flex min-h-[44px] items-center gap-3">
              <input type="checkbox" className="h-5 w-5" checked={!!edit.canSeeSensitive} onChange={(e) => setEdit({ ...edit, canSeeSensitive: e.target.checked })} />
              Can see sensitive documents
            </label>
            <ErrorLine error={patchUser.error} />
            <div className="flex flex-wrap gap-3">
              <button className={btnPrimary} onClick={() => patchUser.mutate({ id: edit.id, body: { role: edit.role, canSeeSensitive: !!edit.canSeeSensitive } })}>Save</button>
              {edit.status === 'active' ? (
                <button className={btnDanger} onClick={() => patchUser.mutate({ id: edit.id, body: { status: 'deactivated' } })}>Deactivate</button>
              ) : (
                <button className={btnSecondary} onClick={() => patchUser.mutate({ id: edit.id, body: { status: 'active' } })}>Reactivate</button>
              )}
              <button className={btnSecondary} onClick={() => setEdit(null)}>Close</button>
            </div>
            <p className={`text-sm ${muted}`}>Deactivating signs them out everywhere. Their items stay.</p>
          </div>
        </div>
      )}
    </>
  );
}

type Page = { title: string; single?: boolean; render: (role: Role) => React.ReactNode };

const PAGES: Record<string, Page> = {
  household: { title: 'Household and people', render: () => <Members /> },
  profile: { single: true, title: 'My profile', render: () => <Profile part="profile" /> },
  notifications: { single: true, title: 'Notifications', render: () => <Profile part="notifications" /> },
  appearance: { single: true, title: 'Appearance', render: () => <Profile part="appearance" /> },
  security: { title: 'Security and devices', render: () => <Profile part="security" /> },
  sync: { single: true, title: 'Sync and backups', render: () => <Profile part="sync" /> },
  about: { single: true, title: 'About and updates', render: () => <Profile part="about" /> },
};

function NavRow({ to, icon: Icon, label, hint, badge }: { to: string; icon: LucideIcon; label: string; hint?: string; badge?: string }) {
  return (
    <li>
      <Link to={to} className="flex min-h-[56px] items-center gap-3 px-4 py-2 active:bg-page">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-page text-ink-2"><Icon size={20} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{label}</span>
          {hint && <span className={`block truncate text-sm ${muted}`}>{hint}</span>}
        </span>
        {badge && <span className="rounded-full bg-warn-chip px-2 py-0.5 text-xs text-on-warn-chip">{badge}</span>}
        <ChevronRight size={18} className="shrink-0 text-ink-2" aria-hidden />
      </Link>
    </li>
  );
}

function NavGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6" role="group" aria-label={title}>
      <h2 className="mb-2 px-1 text-sm font-semibold uppercase tracking-wide text-ink-2">{title}</h2>
      <ul className={`${card} divide-y divide-line overflow-hidden !p-0`}>{children}</ul>
    </div>
  );
}

function SettingsHome() {
  const me = useMe().data!;
  const hh = useHousehold().data;
  const sync = useSyncState();
  const pending = usePendingCount();
  const { available } = useUpdateState();
  const { data, isPending } = useQuery({ queryKey: ['health'], queryFn: fetchHealth, refetchInterval: 30_000 });
  const canFields = me.user.role === 'owner' || me.user.role === 'adult';
  const status = isPending ? 'Server: checking…' : data ? 'Server: OK' : 'Server: offline';
  const syncHint = sync === 'offline' ? 'Offline' : pending ? `${pending} waiting to upload` : 'Up to date';
  return (
    <>
      <Link to="/settings/profile" className={`${card} mt-4 flex items-center gap-4`}>
        <Avatar person={me.user as Person} size={56} />
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">{me.user.name}</span>
          <span className={`block text-sm ${muted}`}>{ROLE_LABEL[me.user.role]}{hh ? ` · ${hh.name}` : ''}</span>
        </span>
        <ChevronRight size={18} className="text-ink-2" aria-hidden />
      </Link>
      <NavGroup title="Household">
        <NavRow to="/settings/household" icon={Users} label="Household and people" hint={hh ? `${hh.name} · invites, roles, units` : undefined} />
        {canFields && <NavRow to="/custom-fields" icon={ListPlus} label="Custom fields" hint="Extra fields on cars, things and items" />}
      </NavGroup>
      <NavGroup title="You">
        <NavRow to="/settings/notifications" icon={Bell} label="Notifications" hint="Quiet hours, daily digest, what to hear about" />
        <NavRow to="/settings/appearance" icon={Palette} label="Appearance" hint="Light, dark or system" />
        <NavRow to="/settings/security" icon={ShieldCheck} label="Security and devices" hint="PIN, passkey, signed-in devices" />
      </NavGroup>
      <NavGroup title="App">
        <NavRow to="/settings/sync" icon={RefreshCw} label="Sync and backups" hint={syncHint} />
        <NavRow to="/settings/about" icon={Info} label="About and updates" hint={`iAdult ${APP_VERSION}`} badge={available ? 'Update' : undefined} />
      </NavGroup>
      <p className={`mt-6 text-center text-sm ${muted}`} role="status">{status}</p>
    </>
  );
}

export function Settings() {
  const me = useMe().data;
  const { page } = useParams();
  const current = page ? PAGES[page] : undefined;
  if (page && !current) return <Navigate to="/settings" replace />;
  return (
    <section>
      {current ? (
        <Link to="/settings" className="-ml-2 inline-flex min-h-[44px] items-center gap-1 px-2 font-medium text-ink">
          <ChevronLeft size={20} aria-hidden /> Settings
        </Link>
      ) : null}
      <h1 className="text-2xl font-semibold">{current ? current.title : 'Settings'}</h1>
      {me && (current ? <div className={`mt-4 space-y-4 ${current.single ? '[&_section>h2]:sr-only' : ''}`}>{current.render(me.user.role)}</div> : <SettingsHome />)}
    </section>
  );
}
