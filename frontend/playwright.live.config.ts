import { defineConfig } from '@playwright/test';

const baseURL = process.env.LIVE_FRONTEND_URL;

if (!baseURL || !['127.0.0.1', 'localhost'].includes(new URL(baseURL).hostname)) {
  throw new Error('LIVE_FRONTEND_URL must point to the running local frontend.');
}

export default defineConfig({
  testDir: './tests/live',
  outputDir: './test-results/live',
  fullyParallel: false,
  workers: 1,
  timeout: 240000,
  expect: { timeout: 20000 },
  reporter: [['list'], ['json', { outputFile: './test-results/live/report.json' }]],
  use: {
    baseURL,
    viewport: { width: 1440, height: 1000 },
    trace: 'off',
    screenshot: 'off',
  },
});
