import { defineConfig, devices } from '@playwright/test';

/**
 * E2E runs the built API and web app against the local dev database (pnpm infra:up).
 * Locally, already-running servers on :3000 / :4000 are reused.
 */
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? 'postgresql://habitloop:habitloop@localhost:5432/habitloop';
const reuse = !process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node ../api/dist/main.js',
      url: 'http://localhost:4000/v1/health',
      reuseExistingServer: reuse,
      env: {
        ...process.env,
        DATABASE_URL,
        PORT: '4000',
        WEB_ORIGIN: 'http://localhost:3000',
        APP_ENV: 'local',
        NODE_ENV: 'development',
        AUTH_RATE_LIMIT: '1000',
        // The API also runs the background jobs: keep e2e events out of the real GA4 property
        // (blank = unset; they are still written to our database) and send no reminder emails.
        GA4_MEASUREMENT_ID: '',
        GA4_API_SECRET: '',
        REMINDERS_ENABLED: 'false',
      } as Record<string, string>,
    },
    {
      command: 'pnpm start',
      url: 'http://localhost:3000',
      reuseExistingServer: reuse,
    },
  ],
});
