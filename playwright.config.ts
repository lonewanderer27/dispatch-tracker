import { defineConfig, devices } from '@playwright/test'
import { AUTH } from './e2e/constants'

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173'

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  // Lazy-loaded pages and multi-navigation journeys need >30s on 2-vCPU CI runners.
  timeout: 60_000,
  expect: {
    // Lazy-loaded pages mount and fetch lookup lists after auth; 5s is too tight on CI runners.
    timeout: 10_000,
  },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /global\.setup\.ts/,
    },
    {
      name: 'chromium',
      testIgnore: /global\.setup\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: AUTH.user },
      dependencies: ['setup'],
    },
  ],
  webServer: {
    command: 'pnpm dev --host 127.0.0.1 --port 5173 --strictPort',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
