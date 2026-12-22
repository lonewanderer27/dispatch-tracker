import { defineConfig, devices } from '@playwright/test'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173'

// A slow, watchable run of the whole user journey that records a video. Not part of `pnpm test:e2e`:
// it has its own config and its files end in `.demo.ts`. Run it with `pnpm demo`.
export default defineConfig({
  testDir: './e2e/demo',
  testMatch: /.*\.demo\.ts/,
  workers: 1,
  timeout: 10 * 60_000,
  reporter: [['list']],
  outputDir: 'e2e/demo/output',
  use: {
    baseURL: BASE_URL,
    ...devices['Desktop Chrome'],
    headless: false,
    viewport: { width: 1600, height: 900 },
    video: { mode: 'on', size: { width: 1600, height: 900 } },
    launchOptions: { slowMo: 120 },
  },
  webServer: {
    command: 'pnpm dev --host 127.0.0.1 --port 5173 --strictPort',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
