import type { AnalyticsEventRow, AnalyticsEventWriter } from '@habitloop/analytics/server';
import type { PrismaClient } from '@habitloop/db';

/**
 * Idempotent insert into analytics_events:
 * - `ON CONFLICT (event_id) DO NOTHING`: a retried or duplicated job never creates a second row;
 * - rows about a user that no longer exists are skipped (account deleted while events were
 *   queued: docs/ANALYTICS.md §7 promises their analytics rows are gone).
 */
export class PrismaAnalyticsEventWriter implements AnalyticsEventWriter {
  constructor(private readonly db: PrismaClient) {}

  async insert(row: AnalyticsEventRow): Promise<boolean> {
    const inserted = await this.db.$executeRaw`
      INSERT INTO analytics_events
        (id, event_id, name, user_id, anonymous_id, session_id, properties, context, source, occurred_at)
      SELECT gen_random_uuid(), ${row.eventId}, ${row.name}, ${row.userId}::uuid, ${row.anonymousId},
             ${row.sessionId}, ${JSON.stringify(row.properties)}::jsonb,
             ${JSON.stringify(row.context)}::jsonb, ${row.source}, ${row.occurredAt}
      WHERE ${row.userId}::uuid IS NULL
         OR EXISTS (SELECT 1 FROM users WHERE id = ${row.userId}::uuid)
      ON CONFLICT (event_id) DO NOTHING`;
    return inserted === 1;
  }
}
