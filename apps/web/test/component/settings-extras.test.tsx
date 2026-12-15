import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/api', async (orig) => ({
  ...(await orig<typeof import('../../src/lib/api')>()),
  fetchHealthInfo: async () => ({ version: '1.2.3', lastBackupAt: null, lastBackupBytes: null, warnings: ['Last backup attempt failed'] }),
}));
vi.mock('../../src/lib/store/hooks', () => ({ useSyncState: () => 'offline', usePendingCount: () => 2 }));

import { About, SyncAndBackups } from '../../src/routes/Settings';

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe('Settings extras', () => {
  it('shows sync status, pending changes and backup warnings', async () => {
    wrap(<SyncAndBackups />);
    expect(screen.getByText(/Offline/)).toBeTruthy();
    expect(screen.getByText('2 changes waiting to upload.')).toBeTruthy();
    expect(await screen.findByText('Last backup attempt failed')).toBeTruthy();
    expect(screen.getByText('Last backup: none yet')).toBeTruthy();
  });
  it('shows the server version in About', async () => {
    wrap(<About />);
    expect(await screen.findByText('Server version: 1.2.3')).toBeTruthy();
  });
});
