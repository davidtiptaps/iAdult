import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMe } from '../../src/lib/auth';

const cached = { user: { id: 'u1', name: 'David' } };
const wrap = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('useMe when the server is unreachable', () => {
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  it('keeps the remembered user on a 502 from Tailscale', async () => {
    localStorage.setItem('iadult.me', JSON.stringify(cached));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 502 })));
    const { result } = renderHook(() => useMe(), { wrapper: wrap });
    await waitFor(() => expect(result.current.data).toEqual(cached));
  });

  it('signs out only on a real 401', async () => {
    localStorage.setItem('iadult.me', JSON.stringify(cached));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    const { result } = renderHook(() => useMe(), { wrapper: wrap });
    await waitFor(() => expect(result.current.data).toBeNull());
    expect(localStorage.getItem('iadult.me')).toBeNull();
  });

  it('shows the remembered user immediately while the server hangs', async () => {
    localStorage.setItem('iadult.me', JSON.stringify(cached));
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
    const { result } = renderHook(() => useMe(), { wrapper: wrap });
    expect(result.current.isPending).toBe(false);
    expect(result.current.data).toEqual(cached);
  });

  it('gives up on a hanging server after the timeout', async () => {
    const { api } = await import('../../src/lib/api');
    vi.stubGlobal('fetch', vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_r, rej) => {
      init.signal?.addEventListener('abort', () => rej(new Error('aborted')));
    })));
    const t = Date.now();
    await expect(api('GET', '/me')).rejects.toBeTruthy();
    expect(Date.now() - t).toBeLessThan(8000);
  }, 10000);
});
