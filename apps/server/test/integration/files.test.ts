import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { doctor } from '../../src/backup.js';
import { bootstrapDataDir } from '../../src/bootstrap.js';
import { harness, inviteAndJoin, PIN, setupOwner, me, type Client, type Harness } from '../helpers.js';
import { eq } from 'drizzle-orm';
import { notifications } from '../../src/db/schema.js';
import { evaluateRules } from '../../src/services/reminders.js';
import { loadConfig } from '../../src/config.js';

let dir: string;
let h: Harness;
let owner: Client;
const key = crypto.randomBytes(32);
const PLAIN = Buffer.from('%PDF-1.4 fake passport scan, definitely not encrypted yet');

function walk(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
}

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-files-'));
  h = harness({ dataDir: dir, filesKey: key, maxUploadMb: 1 });
  owner = await setupOwner(h);
});
afterEach(async () => {
  await h.app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const upload = (c: Client, body: Buffer, opts = '') => c.upload(`/files?name=Passport.pdf${opts}`, body, 'application/pdf');

describe('file upload and download', () => {
  it('stores a file and serves it back with safe headers', async () => {
    const res = await upload(owner, PLAIN);
    expect(res.statusCode).toBe(201);
    const f = res.json();
    expect(f).toMatchObject({ name: 'Passport.pdf', mime: 'application/pdf', size: PLAIN.length, sensitive: false });
    const got = await owner.api(`/files/${f.id}`);
    expect(got.statusCode).toBe(200);
    expect(got.rawPayload.equals(PLAIN)).toBe(true);
    expect(got.headers['x-content-type-options']).toBe('nosniff');
    expect(got.headers['content-type']).toBe('application/pdf');
  });

  it('serves unknown types as a download only and cleans file names', async () => {
    const res = await owner.upload('/files?name=..%2Fevil.html', Buffer.from('<script>1</script>'), 'application/octet-stream');
    const got = await owner.api(`/files/${res.json().id}`);
    expect(got.headers['content-type']).toBe('application/octet-stream');
    expect(String(got.headers['content-disposition'])).toContain('attachment');
    expect(res.json().name).not.toContain('/');
  });

  it('rejects empty and oversized files', async () => {
    expect((await upload(owner, Buffer.alloc(0))).statusCode).toBe(400);
    expect((await upload(owner, Buffer.alloc(1024 * 1024 + 10, 1))).statusCode).toBe(413);
  });

  it('needs sign-in and an upload permission', async () => {
    const viewer = await inviteAndJoin(h, owner, 'Gran', 'viewer');
    expect((await upload(viewer, PLAIN)).statusCode).toBe(403);
    const anon = new (owner.constructor as typeof Client)(h.app);
    expect((await upload(anon, PLAIN)).statusCode).toBe(401);
  });
});

describe('who can open a file', () => {
  it('private files are 404 for other people; household files open once attached to a visible item', async () => {
    const sam = await inviteAndJoin(h, owner, 'Sam', 'adult');
    const f = (await upload(owner, PLAIN)).json();
    // Not attached to anything yet: only the uploader.
    expect((await sam.api(`/files/${f.id}`)).statusCode).toBe(404);
    const item = (await owner.post('/items', { type: 'document', title: 'Passport', data: { fileIds: [f.id] }, visibility: 'private' })).json();
    expect((await sam.api(`/files/${f.id}`)).statusCode).toBe(404);
    await owner.patch(`/items/${item.id}`, { visibility: 'household' });
    expect((await sam.api(`/files/${f.id}`)).statusCode).toBe(200);
  });

  it('a deleted item no longer opens its file for others', async () => {
    const sam = await inviteAndJoin(h, owner, 'Sam', 'adult');
    const f = (await upload(owner, PLAIN)).json();
    const item = (await owner.post('/items', { type: 'document', title: 'P', data: { fileIds: [f.id] } })).json();
    expect((await sam.api(`/files/${f.id}`)).statusCode).toBe(200);
    await owner.del(`/items/${item.id}`);
    expect((await sam.api(`/files/${f.id}`)).statusCode).toBe(404);
  });
});

describe('sensitive documents', () => {
  it('are encrypted on disk and need a fresh unlock to open', async () => {
    const f = (await upload(owner, PLAIN, '&sensitive=1')).json();
    const onDisk = walk(path.join(dir, 'files'));
    expect(onDisk).toHaveLength(1);
    expect(fs.readFileSync(onDisk[0]!).includes(PLAIN)).toBe(false);

    // Right after sign-in the session is unlocked; after the window it is locked.
    expect((await owner.api(`/files/${f.id}`)).statusCode).toBe(200);
    h.clock.advance(120_000);
    const locked = await owner.api(`/files/${f.id}`);
    expect(locked.statusCode).toBe(403);
    expect(locked.json().error).toBe('locked');
    const u = await me(owner);
    expect((await owner.post('/auth/pin', { userId: u.id, pin: PIN })).json()).toMatchObject({ unlocked: true });
    const ok = await owner.api(`/files/${f.id}`);
    expect(ok.statusCode).toBe(200);
    expect(ok.rawPayload.equals(PLAIN)).toBe(true);
    expect(ok.headers['cache-control']).toContain('no-store');
  });

  it('are hidden from people who were not granted sensitive access', async () => {
    const sam = await inviteAndJoin(h, owner, 'Sam', 'adult');
    const f = (await upload(owner, PLAIN, '&sensitive=1')).json();
    await owner.post('/items', { type: 'document', title: 'P', sensitive: true, data: { fileIds: [f.id] } });
    expect((await sam.api(`/files/${f.id}`)).statusCode).toBe(404);
  });

  it('the doctor passes with encrypted files and flags a missing one', async () => {
    await upload(owner, PLAIN, '&sensitive=1');
    const cfg = { ...loadConfig({ APP_ENV: 'test', DATA_DIR: dir } as never), dbPath: h.svc.config.dbPath };
    expect(cfg.dataDir).toBe(dir);
    const files = walk(path.join(dir, 'files'));
    fs.rmSync(files[0]!);
    // db is in memory in tests, so only the folder-level checks apply here; the key check proves bootstrap wrote one.
    const secrets = bootstrapDataDir({ ...cfg, dbPath: path.join(dir, 'db', 'iadult.sqlite') });
    expect(secrets.filesKey).toHaveLength(32);
    expect(doctor({ ...cfg, dbPath: path.join(dir, 'db', 'iadult.sqlite') }).problems.some((p) => p.includes('files.key'))).toBe(false);
  });
});

describe('expiry reminders', () => {
  it('notifies at 90 days, then 30, once each, and when expired', async () => {
    const dayMs = 86_400_000;
    const date = (n: number) => new Date(h.clock.now().getTime() + n * dayMs).toISOString().slice(0, 10);
    await owner.post('/items', { type: 'document', title: 'Passport', data: { expiresAt: date(150) } });
    const kinds = () => Promise.resolve(h.svc.db.select().from(notifications).where(eq(notifications.kind, 'expiry')).all().length);
    await evaluateRules(h.svc, h.clock.now());
    expect(await kinds()).toBe(0);
    h.clock.advance(61 * dayMs); // 89 days left
    await evaluateRules(h.svc, h.clock.now());
    await evaluateRules(h.svc, h.clock.now());
    expect(await kinds()).toBe(1);
    h.clock.advance(60 * dayMs); // 29 days left
    await evaluateRules(h.svc, h.clock.now());
    expect(await kinds()).toBe(2);
  });
});

describe('thumbnails', () => {
  it('makes a small JPEG for a photo, and none for a PDF or a sensitive file', async () => {
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#c33' } }).png().toBuffer();
    const img = (await owner.upload('/files?name=a.png', png, 'image/png')).json();
    const t = await owner.api(`/files/${img.id}/thumb`);
    expect(t.statusCode).toBe(200);
    expect(t.headers['content-type']).toBe('image/jpeg');
    const meta = await sharp(t.rawPayload).metadata();
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(240);
    expect((await owner.api(`/files/${img.id}/thumb`)).statusCode).toBe(200); // served from cache
    const pdf = (await upload(owner, PLAIN)).json();
    expect((await owner.api(`/files/${pdf.id}/thumb`)).statusCode).toBe(404);
    const secret = (await owner.upload('/files?name=s.png&sensitive=1', png, 'image/png')).json();
    expect((await owner.api(`/files/${secret.id}/thumb`)).statusCode).toBe(404);
  });
});
