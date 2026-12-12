import { DbDestination, Ga4MeasurementProtocolDestination } from '@habitloop/analytics/server';
import type { PrismaClient } from '@habitloop/db';
import type { DestinationsByKind } from './forwarders';
import type { Env } from '../config/env';
import { PrismaAnalyticsEventWriter } from './prisma-writer';

/** Destinations from the environment; a vendor without credentials is left out (jobs skipped). */
export function destinationsFromEnv(env: Env, db: PrismaClient): DestinationsByKind {
  return {
    db: new DbDestination(new PrismaAnalyticsEventWriter(db)),
    ga4:
      env.GA4_MEASUREMENT_ID && env.GA4_API_SECRET
        ? new Ga4MeasurementProtocolDestination({
            measurementId: env.GA4_MEASUREMENT_ID,
            apiSecret: env.GA4_API_SECRET,
            endpoint: env.GA4_ENDPOINT,
            validate: env.GA4_VALIDATE,
            origin: env.WEB_ORIGIN,
          })
        : null,
  };
}
