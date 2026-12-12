import { Global, Logger, Module } from '@nestjs/common';
import {
  ConsoleDestination,
  forwardJobOptions,
  FORWARD_QUEUES,
  QueueDestination,
  type Destination,
  type ForwardJob,
  type VendorKind,
} from '@habitloop/analytics';
import { Queue } from 'bullmq';
import { ENV, type Env } from '../../config/env';
import { ANALYTICS_DESTINATIONS, AnalyticsService } from './analytics.service';

/**
 * Server events are validated here and enqueued, one queue per destination; the jobs module
 * (src/jobs) delivers them (docs/ANALYTICS.md §4). Tests replace ANALYTICS_DESTINATIONS with in-memory destinations.
 */
function queueDestinations(env: Env): Destination[] {
  const kinds: VendorKind[] = ['ga4', 'db'];
  return kinds.map((kind) => {
    const queue = new Queue<ForwardJob>(FORWARD_QUEUES[kind], {
      connection: { url: env.REDIS_URL },
      prefix: env.ANALYTICS_QUEUE_PREFIX,
      defaultJobOptions: forwardJobOptions(),
    });
    return new QueueDestination(kind, queue);
  });
}

@Global()
@Module({
  providers: [
    {
      provide: ANALYTICS_DESTINATIONS,
      inject: [ENV],
      useFactory: (env: Env): Destination[] => {
        const logger = new Logger('Analytics');
        const destinations: Destination[] = env.ANALYTICS_ENABLED ? queueDestinations(env) : [];
        if (env.ANALYTICS_DEBUG) {
          destinations.push(
            new ConsoleDestination({ log: (...args: unknown[]) => logger.debug(args) }),
          );
        }
        return destinations;
      },
    },
    AnalyticsService,
  ],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
