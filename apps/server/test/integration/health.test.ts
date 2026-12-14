import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';

describe('GET /health', () => {
  let app: FastifyInstance;
  afterEach(() => app.close());

  it('reports version, uptime and database state', async () => {
    app = buildApp({ dbPath: ':memory:' });
    for (const url of ['/health', '/api/health']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body).toMatchObject({
        status: 'ok',
        env: expect.any(String),
        db: { ok: true },
        lastBackupAt: null,
        schedulerLastTick: null,
        queueDepth: 0,
      });
      expect(body.db.migrations).toBeGreaterThan(0);
      expect(body.version).toMatch(/^\d+\.\d+\.\d+/);
      expect(typeof body.uptimeSeconds).toBe('number');
    }
  });
});
