import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 15000 },
  use: {
    baseURL: 'http://127.0.0.1:3001',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'node tests/mock-api.mjs 4318',
      url: 'http://127.0.0.1:4318/api/v1/__test-stats',
      reuseExistingServer: false,
    },
    {
      command: 'node ../node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3001',
      url: 'http://127.0.0.1:3001/login',
      reuseExistingServer: false,
      env: { API_BASE_URL: 'http://127.0.0.1:4318/api/v1' },
      timeout: 120000,
    },
  ],
});
