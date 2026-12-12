import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Test database URL: DATABASE_URL_TEST (env or repo-root .env), else the compose default. */
export function testDatabaseUrl(): string {
  const rootEnv = resolve(process.cwd(), '../../.env'); // Vitest runs from apps/api
  if (!process.env.DATABASE_URL_TEST && existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  return (
    process.env.DATABASE_URL_TEST ??
    'postgresql://habitloop:habitloop@localhost:5432/habitloop_test'
  );
}
