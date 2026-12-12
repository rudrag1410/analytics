import type { PrismaClient } from './generated/prisma/client';

/**
 * First-party analytics reports over `analytics_events` and the business tables.
 * Used by the API's admin dashboard and the reconciliation CLI. All windows are UTC days ending now.
 */

export interface ReportWindow {
  from: Date;
  to: Date;
}

export function windowOf(days: number, now: Date = new Date()): ReportWindow {
  return { from: new Date(now.getTime() - days * 24 * 3600 * 1000), to: now };
}

export const FUNNEL_STEPS = [
  { step: 'Visited', event: 'page_viewed', by: 'anonymous' },
  { step: 'Started signup', event: 'signup_started', by: 'anonymous' },
  { step: 'Signed up', event: 'signup_completed', by: 'user' },
  { step: 'Onboarded', event: 'onboarding_completed', by: 'user' },
  { step: 'Activated', event: 'user_activated', by: 'user' },
  { step: 'Upgraded to Pro', event: 'plan_upgraded', by: 'user' },
] as const;

export async function funnel(db: PrismaClient, w: ReportWindow) {
  const rows = await db.$queryRaw<{ name: string; anon: number; users: number }[]>`
    SELECT name,
           count(DISTINCT anonymous_id)::int AS anon,
           count(DISTINCT user_id)::int      AS users
    FROM analytics_events
    WHERE occurred_at >= ${w.from} AND occurred_at < ${w.to}
      AND name IN ('page_viewed','signup_started','signup_completed','onboarding_completed',
                   'user_activated','plan_upgraded')
    GROUP BY name`;
  const by = new Map(rows.map((r) => [r.name, r]));
  return FUNNEL_STEPS.map((s) => {
    const r = by.get(s.event);
    return { step: s.step, event: s.event, actors: r ? (s.by === 'user' ? r.users : r.anon) : 0 };
  });
}

/** Weekly retention: cohort = ISO week of signup_completed; active = checkin_completed that week. */
export async function retention(db: PrismaClient, w: ReportWindow, maxWeeks = 8) {
  const rows = await db.$queryRaw<{ cohort: Date; week: number; users: number }[]>`
    WITH cohorts AS (
      SELECT user_id, date_trunc('week', min(occurred_at)) AS cohort
      FROM analytics_events
      WHERE name = 'signup_completed' AND user_id IS NOT NULL
      GROUP BY user_id
      HAVING min(occurred_at) >= ${w.from} AND min(occurred_at) < ${w.to}
    ),
    activity AS (
      SELECT DISTINCT e.user_id,
             (extract(epoch FROM date_trunc('week', e.occurred_at) - c.cohort) / 604800)::int AS week
      FROM analytics_events e JOIN cohorts c USING (user_id)
      WHERE e.name = 'checkin_completed'
    )
    SELECT c.cohort, a.week, count(DISTINCT a.user_id)::int AS users
    FROM cohorts c LEFT JOIN activity a USING (user_id)
    GROUP BY c.cohort, a.week
    UNION ALL
    SELECT cohort, -1 AS week, count(*)::int AS users FROM cohorts GROUP BY cohort
    ORDER BY 1, 2`;
  const now = w.to.getTime();
  const out = new Map<string, { size: number; counts: Map<number, number>; start: number }>();
  for (const r of rows) {
    const key = r.cohort.toISOString().slice(0, 10);
    const entry = out.get(key) ?? { size: 0, counts: new Map(), start: r.cohort.getTime() };
    if (r.week === -1) entry.size = r.users;
    else if (r.week !== null && r.week >= 0) entry.counts.set(r.week, r.users);
    out.set(key, entry);
  }
  return [...out].map(([cohort_week, c]) => {
    const elapsed = Math.floor((now - c.start) / (7 * 24 * 3600 * 1000));
    const weeks = Array.from({ length: maxWeeks }, (_, i) =>
      i > elapsed || c.size === 0 ? null : (c.counts.get(i) ?? 0) / c.size,
    );
    return { cohort_week, size: c.size, weeks };
  });
}

export async function volume(db: PrismaClient, w: ReportWindow) {
  const rows = await db.$queryRaw<{ day: Date; client: number; server: number }[]>`
    SELECT d::date AS day,
           count(e.*) FILTER (WHERE e.source = 'client')::int AS client,
           count(e.*) FILTER (WHERE e.source = 'server')::int AS server
    FROM generate_series(date_trunc('day', ${w.from}::timestamptz), ${w.to}::timestamptz, '1 day') d
    LEFT JOIN analytics_events e
      ON e.occurred_at >= d AND e.occurred_at < d + interval '1 day'
     AND e.occurred_at >= ${w.from} AND e.occurred_at < ${w.to}
    GROUP BY d ORDER BY d`;
  return rows.map((r) => ({
    date: r.day.toISOString().slice(0, 10),
    client: r.client,
    server: r.server,
  }));
}

export async function acquisition(db: PrismaClient, w: ReportWindow) {
  return db.$queryRaw<{ source: string; signups: number; activated: number; upgraded: number }[]>`
    WITH signups AS (
      SELECT user_id, coalesce(nullif(properties->>'first_touch_source', ''), '(direct)') AS source
      FROM analytics_events
      WHERE name = 'signup_completed' AND occurred_at >= ${w.from} AND occurred_at < ${w.to}
    )
    SELECT s.source,
           count(DISTINCT s.user_id)::int AS signups,
           count(DISTINCT a.user_id)::int AS activated,
           count(DISTINCT u.user_id)::int AS upgraded
    FROM signups s
    LEFT JOIN analytics_events a ON a.user_id = s.user_id AND a.name = 'user_activated'
    LEFT JOIN analytics_events u ON u.user_id = s.user_id AND u.name = 'plan_upgraded'
    GROUP BY s.source ORDER BY signups DESC, s.source`;
}

export async function reminderClicks(db: PrismaClient, w: ReportWindow) {
  const rows = await db.$queryRaw<{ type: string; sent: number; clicked: number }[]>`
    SELECT t.type,
      (SELECT count(*)::int FROM reminder_logs r
        WHERE r.type::text = t.db_type AND r."sentAt" >= ${w.from} AND r."sentAt" < ${w.to}) AS sent,
      (SELECT count(*)::int FROM analytics_events e
        WHERE e.name = 'reminder_email_clicked' AND e.properties->>'reminder_type' = t.type
          AND e.occurred_at >= ${w.from} AND e.occurred_at < ${w.to}) AS clicked
    FROM (VALUES ('daily', 'DAILY'), ('streak_at_risk', 'STREAK_AT_RISK')) AS t(type, db_type)`;
  return rows;
}

/**
 * Business truth vs tracked rows. Server events are written once per business write, so any gap
 * means lost or duplicated analytics (Redis down, queue backlog, a bug). Users who deleted their
 * account are gone from both sides.
 */
export async function reconciliation(db: PrismaClient, w: ReportWindow) {
  const [r] = await db.$queryRaw<Record<string, number>[]>`
    SELECT
      (SELECT count(*)::int FROM users WHERE "createdAt" >= ${w.from} AND "createdAt" < ${w.to}) AS users,
      (SELECT count(DISTINCT user_id)::int FROM analytics_events
        WHERE name = 'signup_completed' AND occurred_at >= ${w.from} AND occurred_at < ${w.to}) AS signups,
      (SELECT count(*)::int FROM users WHERE "onboardedAt" >= ${w.from} AND "onboardedAt" < ${w.to}) AS onboarded,
      (SELECT count(*)::int FROM analytics_events
        WHERE name = 'onboarding_completed' AND occurred_at >= ${w.from} AND occurred_at < ${w.to}) AS onboarding_events,
      (SELECT count(*)::int FROM habits WHERE "createdAt" >= ${w.from} AND "createdAt" < ${w.to}) AS habits,
      (SELECT count(*)::int FROM analytics_events
        WHERE name = 'habit_created' AND occurred_at >= ${w.from} AND occurred_at < ${w.to}) AS habit_events,
      (SELECT count(*)::int FROM checkins WHERE "createdAt" >= ${w.from} AND "createdAt" < ${w.to}) AS checkins,
      (SELECT count(*)::int FROM analytics_events
        WHERE name = 'checkin_completed' AND occurred_at >= ${w.from} AND occurred_at < ${w.to}) AS checkin_events,
      (SELECT count(*)::int FROM users WHERE "activatedAt" >= ${w.from} AND "activatedAt" < ${w.to}) AS activated,
      (SELECT count(*)::int FROM analytics_events
        WHERE name = 'user_activated' AND occurred_at >= ${w.from} AND occurred_at < ${w.to}) AS activation_events`;
  const row = r!;
  return [
    { check: 'Signups (users → signup_completed)', expected: row.users!, tracked: row.signups! },
    {
      check: 'Onboarding (users → onboarding_completed)',
      expected: row.onboarded!,
      tracked: row.onboarding_events!,
    },
    { check: 'Habits (habits → habit_created)', expected: row.habits!, tracked: row.habit_events! },
    {
      check: 'Check-ins (checkins → checkin_completed)',
      expected: row.checkins!,
      tracked: row.checkin_events!,
    },
    {
      check: 'Activation (users → user_activated)',
      expected: row.activated!,
      tracked: row.activation_events!,
    },
  ];
}

export async function topEvents(db: PrismaClient, w: ReportWindow, limit = 12) {
  return db.$queryRaw<{ name: string; count: number }[]>`
    SELECT name, count(*)::int AS count FROM analytics_events
    WHERE occurred_at >= ${w.from} AND occurred_at < ${w.to}
    GROUP BY name ORDER BY count DESC, name LIMIT ${limit}`;
}
