import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSetupLink } from '../../src/services/accounts.js';
import { Client, harness, inviteAndJoin, me, PIN, setupOwner, tokenFromUrl, type Harness } from '../helpers.js';

let h: Harness;
beforeEach(() => {
  h = harness();
});
afterEach(() => h.app.close());

describe('first-run setup', () => {
  it('needs setup until the first person completes it, then the link stops working', async () => {
    const anon = new Client(h.app);
    expect((await anon.api('/setup/status')).json().needsSetup).toBe(true);
    expect((await anon.api('/me')).statusCode).toBe(401);
    const link = createSetupLink(h.svc.db, h.svc.config, h.clock)!;
    const token = tokenFromUrl(link.url);
    expect((await anon.api(`/setup/status?token=${token}`)).json().tokenValid).toBe(true);

    const owner = await setupOwner(h);
    const m = (await owner.api('/me')).json();
    expect(m.user.role).toBe('owner');
    expect(m.household.name).toBe('The Smiths');
    expect(m.user.initials).toBe('OO');
    // The link created inside setupOwner is spent; the earlier one was voided when it was made.
    const again = await anon.post('/setup/start', { token, householdName: 'x', profile: { name: 'Eve', initials: '', color: '#000000' } });
    expect(again.statusCode).toBe(410);
    expect((await anon.api('/setup/status')).json().needsSetup).toBe(false);
    expect(createSetupLink(h.svc.db, h.svc.config, h.clock)).toBeNull();
  });

  it('refuses an expired link (24 hours)', async () => {
    const link = createSetupLink(h.svc.db, h.svc.config, h.clock)!;
    h.clock.advance(25 * 3_600_000);
    const c = new Client(h.app);
    const r = await c.post('/setup/start', { token: tokenFromUrl(link.url), householdName: 'x', profile: { name: 'Eve', initials: '', color: '#000000' } });
    expect(r.statusCode).toBe(410);
  });

  it('shows the recovery code once and stores only hashes', async () => {
    const owner = await setupOwner(h);
    const code = (owner as Client & { recoveryCode?: string }).recoveryCode!;
    expect(code).toMatch(/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);
    const row = h.svc.db.$client.prepare('select pin_hash, recovery_hash from users').get() as { pin_hash: string; recovery_hash: string };
    expect(row.pin_hash).toMatch(/^\$argon2id\$/);
    expect(row.recovery_hash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(row)).not.toContain(code);
    expect(JSON.stringify(row)).not.toContain(PIN);
  });
});

describe('sign-in', () => {
  it('signs in with a PIN, sets secure-style cookies, and signs out', async () => {
    const owner = await setupOwner(h);
    const id = (await me(owner)).id;
    const c = new Client(h.app);
    const res = await c.post('/auth/pin', { userId: id, pin: PIN });
    expect(res.statusCode).toBe(200);
    const cookie = String(([] as string[]).concat(res.headers['set-cookie'] as string)[0]);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect((await c.api('/me')).statusCode).toBe(200);
    expect((await c.post('/auth/logout')).statusCode).toBe(204);
    expect((await c.api('/me')).statusCode).toBe(401);
  });

  it('locks out after repeated wrong PINs', async () => {
    const owner = await setupOwner(h);
    const id = (await me(owner)).id;
    const c = new Client(h.app);
    for (let i = 0; i < 5; i++) expect((await c.post('/auth/pin', { userId: id, pin: '000000' })).statusCode).toBe(401);
    const locked = await c.post('/auth/pin', { userId: id, pin: PIN });
    expect(locked.statusCode).toBe(429);
    h.clock.advance(0);
  });

  it('rejects a short or non-numeric PIN at setup', async () => {
    const link = createSetupLink(h.svc.db, h.svc.config, h.clock)!;
    const c = new Client(h.app);
    const s = await c.post('/setup/start', { token: tokenFromUrl(link.url), householdName: 'x', profile: { name: 'Eve', initials: '', color: '#000000' } });
    const r = await c.post('/setup/complete', { flowId: s.json().flowId, skipPasskey: true, pin: '123' });
    expect(r.statusCode).toBe(400);
  });

  it('a recovery code signs you in once and issues a new code', async () => {
    const owner = await setupOwner(h);
    const code = (owner as Client & { recoveryCode?: string }).recoveryCode!;
    const id = (await me(owner)).id;
    const c = new Client(h.app);
    const bad = await c.post('/auth/recover', { userId: id, code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF' });
    expect(bad.statusCode).toBe(401);
    const ok = await c.post('/auth/recover', { userId: id, code: code.toLowerCase() });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().newRecoveryCode).not.toBe(code);
    expect((await c.api('/me')).statusCode).toBe(200);
    const again = await new Client(h.app).post('/auth/recover', { userId: id, code });
    expect(again.statusCode).toBe(401);
  });

  it('sessions: 30-day sliding on trusted devices, 12 hours otherwise', async () => {
    const owner = await setupOwner(h);
    const id = (await me(owner)).id;
    const trusted = new Client(h.app);
    await trusted.post('/auth/pin', { userId: id, pin: PIN, trust: true });
    const untrusted = new Client(h.app);
    await untrusted.post('/auth/pin', { userId: id, pin: PIN, trust: false });
    h.clock.advance(13 * 3_600_000);
    expect((await untrusted.api('/me')).statusCode).toBe(401);
    expect((await trusted.api('/me')).statusCode).toBe(200);
    // Using it keeps sliding: still valid 29 days after the last use, twice over.
    for (let i = 0; i < 3; i++) {
      h.clock.advance(20 * 86_400_000);
      expect((await trusted.api('/me')).statusCode).toBe(200);
    }
    h.clock.advance(31 * 86_400_000);
    expect((await trusted.api('/me')).statusCode).toBe(401);
  });

  it('passkey sign-in rejects a made-up assertion', async () => {
    const c = new Client(h.app);
    const o = await c.post('/auth/passkey/login/options');
    expect(o.statusCode).toBe(200);
    const r = await c.post('/auth/passkey/login/verify', { flowId: o.json().flowId, response: { id: 'nope', rawId: 'nope', type: 'public-key', response: {}, clientExtensionResults: {} } });
    expect(r.statusCode).toBe(401);
  });
});

describe('owner flow: invite, accept, role change, deactivate, reset', () => {
  it('walks the whole life of a second person', async () => {
    const owner = await setupOwner(h);
    // Invite is Owner only and shows as Pending.
    const inv = await owner.post('/invites', { name: 'Sam', role: 'adult' });
    expect(inv.statusCode).toBe(201);
    expect(inv.json().qrSvg).toContain('<svg');
    expect((await owner.api('/invites')).json()[0]).toMatchObject({ name: 'Sam', status: 'pending' });
    const token = tokenFromUrl(inv.json().url);
    const sam = new Client(h.app, 'Mozilla/5.0 (iPhone)');
    expect((await sam.api(`/invites/${token}`)).json()).toMatchObject({ name: 'Sam', householdName: 'The Smiths' });
    const start = await sam.post(`/invites/${token}/start`, { profile: { color: '#0d9488' } });
    const acc = await sam.post(`/invites/${token}/accept`, { flowId: start.json().flowId, skipPasskey: true, pin: PIN });
    expect(acc.statusCode).toBe(201);
    expect((await owner.api('/invites')).json()[0].status).toBe('accepted');
    expect((await sam.api('/me')).json().user).toMatchObject({ name: 'Sam', role: 'adult' });

    // Opening the same link again fails with a friendly message.
    const second = await new Client(h.app).api(`/invites/${token}`);
    expect(second.statusCode).toBe(410);
    expect(second.json().message).toMatch(/already been used/);
    const start2 = await new Client(h.app).post(`/invites/${token}/start`, { profile: { color: '#0d9488' } });
    expect(start2.statusCode).toBe(410);

    // Adults cannot invite or manage people.
    expect((await sam.post('/invites', { name: 'X', role: 'member' })).statusCode).toBe(403);
    const samId = (await me(sam)).id;
    expect((await sam.patch(`/users/${samId}`, { role: 'owner' })).statusCode).toBe(403);

    // Role change applies on the very next request.
    expect((await owner.patch(`/users/${samId}`, { role: 'viewer' })).statusCode).toBe(200);
    expect((await sam.post('/items', { type: 'home', title: 'x' })).statusCode).toBe(403);

    // Deactivate: sessions end, cannot sign in.
    expect((await owner.patch(`/users/${samId}`, { status: 'deactivated' })).statusCode).toBe(200);
    expect((await sam.api('/me')).statusCode).toBe(401);
    expect((await new Client(h.app).post('/auth/pin', { userId: samId, pin: PIN })).statusCode).toBe(401);
    // Reactivate works.
    await owner.patch(`/users/${samId}`, { status: 'active' });
    expect((await new Client(h.app).post('/auth/pin', { userId: samId, pin: PIN })).statusCode).toBe(200);
  });

  it('an invite can be revoked, and expires after 72 hours', async () => {
    const owner = await setupOwner(h);
    const a = (await owner.post('/invites', { name: 'A', role: 'member' })).json();
    expect((await owner.del(`/invites/${a.id}`)).statusCode).toBe(204);
    expect((await owner.api('/invites')).json()[0].status).toBe('revoked');
    expect((await new Client(h.app).api(`/invites/${tokenFromUrl(a.url)}`)).statusCode).toBe(410);
    const b = (await owner.post('/invites', { name: 'B', role: 'member' })).json();
    h.clock.advance(73 * 3_600_000);
    expect((await new Client(h.app).api(`/invites/${tokenFromUrl(b.url)}`)).statusCode).toBe(410);
    expect((await owner.api('/invites')).json().find((i: { name: string }) => i.name === 'B').status).toBe('expired');
  });

  it('you cannot invite another Owner directly', async () => {
    const owner = await setupOwner(h);
    expect((await owner.post('/invites', { name: 'A', role: 'owner' })).statusCode).toBe(400);
  });

  it('the last Owner cannot be demoted, deactivated or removed; ownership can transfer', async () => {
    const owner = await setupOwner(h);
    const ownerId = (await me(owner)).id;
    const sam = await inviteAndJoin(h, owner, 'Sam', 'adult');
    const samId = (await me(sam)).id;
    for (const body of [{ role: 'adult' }, { status: 'deactivated' }]) {
      const r = await owner.patch(`/users/${ownerId}`, body);
      expect(r.statusCode).toBe(409);
      expect(r.json().error).toBe('last_owner');
    }
    expect((await owner.del(`/users/${ownerId}`)).statusCode).toBe(409);
    // Transfer: promote Sam, then the first Owner may step down.
    expect((await owner.patch(`/users/${samId}`, { role: 'owner' })).statusCode).toBe(200);
    expect((await owner.patch(`/users/${ownerId}`, { role: 'adult' })).statusCode).toBe(200);
    // Now Sam is the only Owner.
    expect((await sam.patch(`/users/${samId}`, { role: 'member' })).statusCode).toBe(409);
  });

  it('deleting a person needs their shared items reassigned first; private items go after 30 days', async () => {
    const owner = await setupOwner(h);
    const sam = await inviteAndJoin(h, owner, 'Sam', 'adult');
    const ownerId = (await me(owner)).id;
    const samId = (await me(sam)).id;
    const shared = (await sam.post('/items', { type: 'home', title: 'Boiler' })).json();
    const secret = (await sam.post('/items', { type: 'home', title: 'Surprise', visibility: 'private' })).json();
    const blocked = await owner.del(`/users/${samId}`);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error).toBe('items_remain');
    const list = (await owner.api(`/users/${samId}/items`)).json();
    expect(list.items.map((i: { id: string }) => i.id)).toEqual([shared.id]);
    expect(list.privateCount).toBe(1);
    expect(JSON.stringify(list)).not.toContain('Surprise');
    expect((await owner.post(`/users/${samId}/reassign`, { toUserId: ownerId })).json().moved).toBe(1);
    const del = await owner.del(`/users/${samId}`);
    expect(del.statusCode).toBe(202);
    expect((await sam.api('/me')).statusCode).toBe(401);
    const { runHousekeeping } = await import('../../src/services/housekeeping.js');
    // Warning goes to the Owner a week before the removal.
    h.clock.advance(24 * 86_400_000);
    await runHousekeeping(h.svc);
    expect((await owner.api('/me/notifications')).json().some((n: { kind: string }) => n.kind === 'purge_warning')).toBe(true);
    // Still there during the grace period (as deactivated: the owner cannot see it either way).
    const row = () => h.svc.db.$client.prepare('select deleted_at from items where id = ?').get(secret.id) as { deleted_at: string | null };
    expect(row().deleted_at).toBeNull();
    h.clock.advance(7 * 86_400_000);
    const r = await runHousekeeping(h.svc);
    expect(r.purged).toBe(1);
    expect(row().deleted_at).not.toBeNull();
  });

  it('reset-owner: a new link lets an Owner regain access and ends old sessions', async () => {
    const owner = await setupOwner(h);
    const id = (await me(owner)).id;
    const link = createSetupLink(h.svc.db, h.svc.config, h.clock, 'owner-reset')!;
    const token = tokenFromUrl(link.url);
    const c = new Client(h.app);
    expect((await c.api(`/setup/reset/status?token=${token}`)).json().owners).toHaveLength(1);
    const start = await c.post('/setup/reset/start', { token, userId: id });
    const done = await c.post('/setup/reset/complete', { flowId: start.json().flowId, skipPasskey: true, pin: '135790' });
    expect(done.statusCode).toBe(200);
    expect((await c.api('/me')).json().user.role).toBe('owner');
    expect((await owner.api('/me')).statusCode).toBe(401); // old device signed out
    expect((await new Client(h.app).post('/auth/pin', { userId: id, pin: '135790' })).statusCode).toBe(200);
    // Single use.
    const again = await new Client(h.app).post('/setup/reset/start', { token, userId: id });
    expect(again.statusCode).toBe(410);
    // A setup link cannot be used as a reset link.
    const setupOnly = createSetupLink(h.svc.db, h.svc.config, h.clock, 'setup');
    expect(setupOnly).toBeNull();
  });
});

describe('devices', () => {
  it('lists devices, notifies other devices of a new sign-in, and revokes', async () => {
    const owner = await setupOwner(h);
    const id = (await me(owner)).id;
    const ipad = new Client(h.app, 'Mozilla/5.0 (iPad; CPU OS 18_0)');
    await ipad.post('/auth/pin', { userId: id, pin: PIN });
    const devs = (await owner.api('/me/devices')).json();
    expect(devs.map((d: { label: string }) => d.label).sort()).toEqual(['iPad', 'iPhone']);
    expect(devs.filter((d: { thisDevice: boolean }) => d.thisDevice)).toHaveLength(1);
    const notes = (await owner.api('/me/notifications')).json();
    const warn = notes.find((n: { kind: string }) => n.kind === 'new_sign_in');
    expect(warn.title).toBe('New sign-in on iPad. Not you?');
    // One-tap revoke from the notification.
    expect((await owner.del(`/me/devices/${warn.data.deviceId}`)).statusCode).toBe(204);
    expect((await ipad.api('/me')).statusCode).toBe(401);
    expect((await owner.api('/me/devices')).json()).toHaveLength(1);
  });

  it('push subscriptions follow the device and are removed on revoke; others see only their own', async () => {
    const owner = await setupOwner(h);
    const sam = await inviteAndJoin(h, owner, 'Sam', 'member');
    expect((await sam.req('PUT', '/api/me/push', { subscription: { endpoint: 'https://push.example/sam' } })).statusCode).toBe(204);
    const samDevice = (await sam.api('/me/devices')).json()[0];
    expect((await sam.api('/devices')).statusCode).toBe(403);
    const all = (await owner.api('/devices')).json();
    expect(all).toHaveLength(2);
    // Members cannot revoke someone else's device; the Owner can.
    expect((await sam.del(`/me/devices/${(await owner.api('/me/devices')).json()[0].id}`)).statusCode).toBe(404);
    expect((await owner.del(`/me/devices/${samDevice.id}`)).statusCode).toBe(204);
    const sub = h.svc.db.$client.prepare('select push_subscription from devices where id = ?').get(samDevice.id) as { push_subscription: string | null };
    expect(sub.push_subscription).toBeNull();
  });
});
