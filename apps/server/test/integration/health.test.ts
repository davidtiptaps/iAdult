import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';

describe('GET /health', () => {
  let app: FastifyInstance;
  afterEach(() => app.close());

  it('returns ok', async () => {
    app = buildApp({ dbPath: ':memory:' });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });
});
