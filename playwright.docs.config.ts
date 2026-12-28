import { defineConfig, devices } from '@playwright/test'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173'

// Captures end-user documentation screenshots into docs-site/src/assets/screenshots/.
// Run locally with `pnpm db:start`, `pnpm db:reset`, and `supabase functions serve` running,
// then execute `pnpm docs:screenshots`. Excluded from `pnpm test:e2e`.
export default defineConfig({
  testDir: './e2e/docs',
  testMatch: /.*\.docs\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [['list']],
  projects: [
    {
      name: 'setup',
      testDir: './e2e',
      testMatch: /global\.setup\.ts/,
      use: { baseURL: BASE_URL },
    },
    {
      name: 'docs-screenshots',
      testDir: './e2e/docs',
      testMatch: /.*\.docs\.ts/,
      dependencies: ['setup'],
      use: {
        baseURL: BASE_URL,
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 2,
      },
    },
  ],
  webServer: {
    command: 'pnpm dev --host 127.0.0.1 --port 5173 --strictPort',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
