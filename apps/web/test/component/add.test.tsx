import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../src/lib/api', () => ({
  api: vi.fn(async (_m: string, p: string) => {
    if (p === '/me') return { user: { id: 'u1', role: 'owner' }, household: { id: 'h1' } };
    return [];
  }),
  apiFetch: vi.fn(),
  ApiError: class ApiError extends Error {},
}));
import { openStore, closeStore, store } from '../../src/lib/store/db';
import { Add } from '../../src/routes/Add';

afterEach(() => { cleanup(); closeStore(); });

describe('Add sheet', () => {
  for (const label of ['Reminder', 'Chore', 'Bill', 'Note']) {
    it(`saves a ${label}`, async () => {
      openStore(`t-${Math.random()}`);
      const qc = new QueryClient();
      render(
        <QueryClientProvider client={qc}><MemoryRouter initialEntries={['/add']}><Routes>
          <Route path="/add" element={<Add />} /><Route path="*" element={<p>done page</p>} />
        </Routes></MemoryRouter></QueryClientProvider>,
      );
      await userEvent.click(await screen.findByRole('button', { name: new RegExp(label) }));
      await userEvent.type(await screen.findByLabelText('What is it?'), 'Test thing');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(async () => expect(await store().items.count()).toBe(1));
      expect(await screen.findByText('done page')).toBeTruthy();
    });
  }
  it('opens straight on the chore form when the type is given, then opens the Chores page', async () => {
    openStore(`t-${Math.random()}`);
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}><MemoryRouter initialEntries={['/add?type=chore']}><Routes>
        <Route path="/add" element={<Add />} /><Route path="/chores" element={<p>chores page</p>} />
      </Routes></MemoryRouter></QueryClientProvider>,
    );
    await userEvent.type(await screen.findByLabelText('What is it?'), 'Bins');
    await userEvent.type(screen.getByLabelText('Room'), 'Kitchen');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('chores page')).toBeTruthy();
    const saved = (await store().items.toArray())[0];
    expect(saved?.type).toBe('chore');
    expect(saved?.data.room).toBe('Kitchen');
  });
});
