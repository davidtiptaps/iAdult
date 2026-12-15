import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';

describe('static PWA hosting', () => {
  let app: FastifyInstance;
  let webDir: string;
  beforeEach(() => {
    webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'iadult-web-'));
    fs.mkdirSync(path.join(webDir, 'assets'));
    fs.writeFileSync(path.join(webDir, 'index.html'), '<!doctype html><title>iAdult</title>');
    fs.writeFileSync(path.join(webDir, 'assets', 'app-abc123.js'), 'console.log(1)');
    app = buildApp({ dbPath: ':memory:', config: { webDir } });
  });
  afterEach(async () => {
    await app.close();
    fs.rmSync(webDir, { recursive: true, force: true });
  });

  it('serves index.html, cached assets and security headers', async () => {
    const idx = await app.inject({ method: 'GET', url: '/' });
    expect(idx.statusCode).toBe(200);
    expect(idx.headers['cache-control']).toBe('no-cache');
    expect(idx.headers['x-content-type-options']).toBe('nosniff');
    expect(idx.headers['referrer-policy']).toBe('no-referrer');
    expect(String(idx.headers['content-security-policy'])).toContain("default-src 'self'");
    const asset = await app.inject({ method: 'GET', url: '/assets/app-abc123.js' });
    expect(asset.headers['cache-control']).toContain('immutable');
  });

  it('falls back to index.html for app routes, but never hides API 404s', async () => {
    const spa = await app.inject({
      method: 'GET',
      url: '/items',
      headers: { accept: 'text/html' },
    });
    expect(spa.statusCode).toBe(200);
    expect(spa.body).toContain('iAdult');
    const api = await app.inject({
      method: 'GET',
      url: '/api/nope',
      headers: { accept: 'text/html' },
    });
    expect(api.statusCode).toBe(404);
    const json = await app.inject({ method: 'GET', url: '/missing.js' });
    expect(json.statusCode).toBe(404);
  });

  it('serves the API under /api', async () => {
    // Items need a signed-in user (401 proves the route is served, not the SPA fallback).
    const res = await app.inject({ method: 'GET', url: '/api/items' });
    expect(res.statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/setup/status' })).statusCode).toBe(200);
    const v = await app.inject({ method: 'GET', url: '/api/version' });
    expect(v.json()).toMatchObject({ api: 1 });
  });
});

describe('API version check', () => {
  it('rejects a client built for another API version with a clear message', async () => {
    const app = buildApp({ dbPath: ':memory:' });
    const old = await app.inject({
      method: 'GET',
      url: '/api/items',
      headers: { 'x-api-version': '0' },
    });
    expect(old.statusCode).toBe(426);
    expect(old.json().message).toContain('out of date');
    const ok = await app.inject({
      method: 'GET',
      url: '/api/setup/status',
      headers: { 'x-api-version': '1' },
    });
    expect(ok.statusCode).toBe(200);
    await app.close();
  });
});
