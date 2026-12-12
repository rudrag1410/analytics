import { Global, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ENV, type Env } from '../config/env';

/**
 * Named per-IP throttlers. A controller opts in with `@UseGuards(ThrottlerGuard)` and skips the
 * limits that are not its own with `@SkipThrottle({ <name>: true })`.
 */
@Global()
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => [
        { name: 'auth', ttl: 60_000, limit: env.AUTH_RATE_LIMIT },
        { name: 'ingest', ttl: 60_000, limit: env.INGEST_RATE_LIMIT },
      ],
    }),
  ],
  exports: [ThrottlerModule],
})
export class RateLimitModule {}
