import { defineConfig } from '@playwright/test';
const port = process.env.AI_PREVIEW_PORT ?? '4174';
const baseURL = 'http://127.0.0.1:' + port;
export default defineConfig({
  testDir: './tests/browser', outputDir: 'test-results-ai', testMatch: '**/ai-connected.spec.ts', timeout: 45_000, workers: 1,
  use: { browserName: 'chromium', channel: 'msedge', headless: true, viewport: { width: 440, height: 956 }, baseURL, colorScheme: 'light' },
  webServer: { command: 'node scripts/preview.mjs', env: { PREVIEW_DIR: '.test-dist', PREVIEW_PORT: port }, url: baseURL, reuseExistingServer: false },
});
