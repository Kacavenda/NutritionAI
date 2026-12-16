import { defineConfig } from '@playwright/test';
const port = process.env.PREVIEW_PORT ?? '4173';
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: './tests/browser', testIgnore: '**/ai-connected.spec.ts', timeout: 30_000, workers: 1,
  use: { browserName: 'chromium', channel: 'msedge', headless: true, viewport: { width: 440, height: 956 }, baseURL, colorScheme: 'light' },
  webServer: { command: 'node scripts/preview.mjs', url: baseURL, reuseExistingServer: true },
});
