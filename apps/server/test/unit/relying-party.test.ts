import { describe, expect, it } from 'vitest';
import type { FastifyRequest } from 'fastify';
import { relyingParty } from '../../src/auth/webauthn.js';

const req = (origin: string) => ({ headers: { origin } }) as unknown as FastifyRequest;
const cfg = (publicUrl?: string) => ({ publicUrl, port: 8787 }) as never;

describe('relyingParty', () => {
  it('uses PUBLIC_URL for a phone on the tailnet name', () => {
    expect(relyingParty(cfg('https://tiptap.tail5b0c9d.ts.net'), req('https://tiptap.tail5b0c9d.ts.net'))).toEqual({
      rpID: 'tiptap.tail5b0c9d.ts.net',
      origins: ['https://tiptap.tail5b0c9d.ts.net'],
    });
  });
  it('falls back to the tailnet origin when PUBLIC_URL is unset', () => {
    expect(relyingParty(cfg(), req('https://tiptap.tail5b0c9d.ts.net')).rpID).toBe('tiptap.tail5b0c9d.ts.net');
  });
  it('keeps localhost for local browsers and refuses unrelated https origins', () => {
    expect(relyingParty(cfg('https://tiptap.tail5b0c9d.ts.net'), req('http://localhost:5173')).rpID).toBe('localhost');
    expect(relyingParty(cfg(), req('https://evil.example.com')).rpID).toBe('localhost');
  });
});
