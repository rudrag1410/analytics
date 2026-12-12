import { z } from 'zod';

export const adminAnalyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export const adminEventsQuerySchema = z.object({
  name: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(50),
});

/** GET /v1/admin/analytics: first-party reports from `analytics_events` (Phase 8). */
export interface AdminAnalyticsResponse {
  days: number;
  generated_at: string;
  /** Unique actors per step in the window; visitors are anonymous ids, the rest users. */
  funnel: { step: string; event: string; actors: number }[];
  /** Weekly cohorts by signup week: share of the cohort with a check-in in week N. */
  retention: { cohort_week: string; size: number; weeks: (number | null)[] }[];
  /** Events per day by source. */
  volume: { date: string; client: number; server: number }[];
  /** Signups by first-touch source. */
  acquisition: { source: string; signups: number; activated: number; upgraded: number }[];
  /** Reminder emails sent vs clicked (click-through rate). */
  reminders: { type: string; sent: number; clicked: number }[];
  /** Business tables vs analytics rows for the window (Phase 9 reconciliation). */
  reconciliation: { check: string; expected: number; tracked: number }[];
  /** Forwarding queues: waiting / failed / dead-lettered jobs (null when Redis is unreachable). */
  pipeline: { queue: string; waiting: number; failed: number }[] | null;
  top_events: { name: string; count: number }[];
}

/** GET /v1/admin/events: the newest stored events. */
export interface AdminEventsResponse {
  count: number;
  /** Stored events per name, all time, ignoring the name filter and limit. */
  totals: { name: string; count: number }[];
  events: {
    event_id: string;
    name: string;
    source: string;
    user_id: string | null;
    anonymous_id: string | null;
    session_id: string | null;
    properties: unknown;
    occurred_at: string;
    received_at: string;
  }[];
}
