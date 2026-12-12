/**
 * Re-enqueue dead-lettered analytics jobs:
 *   pnpm --filter @habitloop/api dlq:replay [limit]
 */
import { loadDotEnv, parseEnv } from './config/env';
import { replayDeadLetters } from './jobs/forwarders';

async function main() {
  loadDotEnv();
  const env = parseEnv();
  const limit = process.argv[2] ? Number(process.argv[2]) : undefined;
  const count = await replayDeadLetters({
    connection: { url: env.REDIS_URL },
    prefix: env.ANALYTICS_QUEUE_PREFIX,
    limit,
  });
  console.log(`Replayed ${count} dead-lettered job(s).`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
