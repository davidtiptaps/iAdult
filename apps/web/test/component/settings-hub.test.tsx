import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
afterEach(cleanup);

vi.mock('../../src/lib/auth', () => ({
  useMe: () => ({ data: { user: { id: 'u1', name: 'David', role: 'owner', color: '#ff8a1f', initials: 'DA', hasPin: false, appLockMinutes: 5 } } }),
  useHousehold: () => ({ data: { name: 'Home', timezone: null, units: 'miles', currency: 'USD' } }),
  usePeople: () => ({ data: [] }),
  useResetSession: () => () => undefined,
}));
vi.mock('../../src/lib/store/hooks', () => ({ useSyncState: () => 'synced', usePendingCount: () => 0 }));

import { Settings } from '../../src/routes/Settings';

const at = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/:page" element={<Settings />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('Settings hub', () => {
  it('shows a short list of rows that open sub-pages', () => {
    at('/settings');
    for (const l of ['Household and people', 'Notifications', 'Appearance', 'Security and devices', 'Sync and backups', 'About and updates']) {
      expect(screen.getByText(l)).toBeTruthy();
    }
    expect(screen.getByText('David')).toBeTruthy();
    expect(screen.queryByText('Quiet hours from')).toBeNull();
  });
  it('a sub-page has the same round Back button as other pages, and its own content', () => {
    at('/settings/appearance');
    expect(screen.getByRole('heading', { level: 1, name: 'Appearance' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
  });
});
