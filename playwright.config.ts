import { defineConfig } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45000,
  fullyParallel: false,
  reporter: 'list',
  use: { baseURL, trace: 'on-first-retry' },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'pnpm exec next start -p 3100',
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: false,
    timeout: 60000,
  },
});
