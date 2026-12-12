import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { testDatabaseUrl } from './test/database-url.js';

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.int.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    // One shared test database: run files one at a time.
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      APP_ENV: 'local',
      DATABASE_URL: testDatabaseUrl(),
      SCRYPT_LOG_N: '10',
      AUTH_RATE_LIMIT: '1000',
      ANALYTICS_ENABLED: 'true',
      ANALYTICS_DEBUG: 'false',
      // Tests that need the forwarders or the reminder tick start them directly.
      JOBS_ENABLED: 'false',
      ADMIN_EMAILS: 'admin@example.com',
      // Hermetic: never pick up a developer's real values from the repo-root .env.
      // Blank = unset (parseEnv), so the code defaults apply.
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      REMINDER_LINK_SECRET: '',
    },
  },
});
