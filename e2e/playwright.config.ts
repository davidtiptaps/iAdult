import { defineConfig, devices } from '@playwright/test';
import { BASE_URL } from './support/server.js';

const viewport = { width: 390, height: 844 };

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  reporter: [['list'], ['html', { open: 'never' }]],
  workers: 1,
  globalSetup: './support/global-setup.ts',
  use: { baseURL: BASE_URL, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'webkit-iphone',
      use: { ...devices['iPhone 14'], viewport },
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 7'], viewport },
    },
  ],
});
