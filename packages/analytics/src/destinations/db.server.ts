import type { Destination, Envelope } from '../types';

/** A row of `analytics_events` (first-party copy). */
export interface AnalyticsEventRow {
  eventId: string;
  name: string;
  userId: string | null;
  anonymousId: string | null;
  sessionId: string | null;
  source: string;
  occurredAt: Date;
  properties: Record<string, unknown>;
  context: Record<string, unknown>;
}

export function toAnalyticsEventRow(e: Envelope): AnalyticsEventRow {
  return {
    eventId: e.event_id,
    name: e.event_name,
    userId: e.user_id,
    anonymousId: e.anonymous_id,
    sessionId: e.session_id,
    source: e.source,
    occurredAt: new Date(e.timestamp),
    properties: e.properties as Record<string, unknown>,
    context: {
      platform: e.platform,
      app_version: e.app_version,
      env: e.env,
      plan: e.plan,
      ga_client_id: e.ga_client_id,
      ga_session_id: e.ga_session_id,
    },
  };
}

/**
 * Writes rows idempotently: a second insert of the same event_id is ignored, never an error.
 * Rows for a user who no longer exists (deleted while events were queued) are not written either.
 */
export interface AnalyticsEventWriter {
  /** Resolves true if inserted, false if the event_id already existed. */
  insert(row: AnalyticsEventRow): Promise<boolean>;
}

export class DbDestination implements Destination {
  readonly name = 'db';
  readonly kind = 'db' as const;

  constructor(private readonly writer: AnalyticsEventWriter) {}

  async handle(envelope: Envelope): Promise<void> {
    await this.writer.insert(toAnalyticsEventRow(envelope));
  }
}
