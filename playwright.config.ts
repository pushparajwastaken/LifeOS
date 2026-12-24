import { defineConfig, devices } from '@playwright/test'
import { readStaging } from './tests/e2e/support/staging'

const PORT = 3100
const baseURL = `http://localhost:${PORT}`

// Throws if the staging variables point at production, before a server starts.
const staging = readStaging()

// The list reporter marks skipped tests without saying why. Workers load this file too, so only the main process prints.
if (!staging.ready && process.env.TEST_WORKER_INDEX === undefined) console.log(`Skipping signed-in tests. ${staging.reason}`)

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'signed-out', testMatch: /signed-out\/.*\.spec\.ts/, use: devices['Desktop Chrome'] },
    { name: 'sign-in', testMatch: /auth\.setup\.ts/, use: devices['Desktop Chrome'] },
    // Two at a time: every page makes many database calls, and a local database on a busy machine falls behind.
    // They also wait for the signed-out tests, which would otherwise use the remaining workers.
    { name: 'signed-in', testMatch: /signed-in\/.*\.spec\.ts/, dependencies: ['sign-in', 'signed-out'], workers: 2, use: devices['Desktop Chrome'] },
  ],
  webServer: {
    // The production build is tested, on its own port. These values win over .env.local, and a server that is
    // already running is never reused, so the tests cannot reach a project they were not given.
    command: `node --run build && node --run start -- -p ${PORT}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: staging.ready ? staging.url : 'http://127.0.0.1:9',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: staging.ready ? staging.anonKey : 'placeholder-anon-key',
      NEXT_PUBLIC_SITE_URL: baseURL,
      NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL: `${baseURL}/auth/callback`,
    },
  },
})
