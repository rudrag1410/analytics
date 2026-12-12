import { z } from 'zod';

/**
 * The event catalog. Must match docs/TRACKING_PLAN.md exactly: names, source, destinations,
 * properties and required-ness are all checked by the drift check (`pnpm check:tracking-plan`).
 */

export type Source = 'client' | 'server';
/** Destinations that the tracking plan routes events to. */
export type VendorKind = 'ga4' | 'db';

export interface EventDefinition {
  /** Where the event is allowed to originate. Server events are never sent from the browser. */
  source: Source;
  /** Destinations this event is routed to (the plan's GA4 / MP / DB columns). */
  destinations: readonly VendorKind[];
  /** Delivered to the first-party DB even without analytics consent (only `consent_updated`). */
  consentExempt?: boolean;
  schema: z.ZodObject;
}

// ---- Shared property types ----
const id = z.uuid();
const count = z.int().nonnegative();
const durationMs = z.int().nonnegative();
const method = z.enum(['email', 'google']);
const frequency = z.enum(['daily', 'weekly']);
const step = z.int().min(1).max(3);
const stepName = z.enum(['pick_goal', 'create_habit', 'set_reminder']);
const upgradeReasons = ['habit_limit', 'insights_locked', 'export_locked', 'settings'] as const;

const ALL: readonly VendorKind[] = ['ga4', 'db'];
/** First-party only (GA4 records sessions itself). */
const DB_ONLY: readonly VendorKind[] = ['db'];

const client = <S extends z.ZodObject>(schema: S, destinations = ALL) =>
  ({ source: 'client', destinations, schema }) as const;
const server = <S extends z.ZodObject>(schema: S, destinations = ALL) =>
  ({ source: 'server', destinations, schema }) as const;

export const catalog = {
  // ---------------- Acquisition ----------------
  page_viewed: client(
    z.object({
      path: z.string().min(1),
      title: z.string().optional(),
      referrer: z.string().optional(),
      utm_source: z.string().optional(),
      utm_medium: z.string().optional(),
      utm_campaign: z.string().optional(),
      utm_content: z.string().optional(),
      utm_term: z.string().optional(),
    }),
  ),
  cta_clicked: client(
    z.object({
      cta_id: z.string().min(1),
      location: z.enum(['hero', 'navbar', 'pricing', 'footer', 'upgrade_modal', 'dashboard']),
      label: z.string(),
    }),
  ),
  pricing_viewed: client(
    z.object({
      plan_shown: z.enum(['free', 'pro', 'all']),
    }),
  ),
  signup_started: client(z.object({ method })),
  signup_submitted: client(z.object({ method })),
  consent_updated: {
    source: 'client',
    destinations: ['db'],
    consentExempt: true,
    schema: z.object({
      analytics: z.boolean(),
      marketing: z.boolean(),
      action: z.enum(['accept_all', 'reject_all', 'customize', 'revoke']),
    }),
  },

  // ---------------- Activation ----------------
  signup_completed: server(
    z.object({
      method,
      first_touch_source: z.string().optional(),
      first_touch_medium: z.string().optional(),
      first_touch_campaign: z.string().optional(),
      last_touch_source: z.string().optional(),
      last_touch_campaign: z.string().optional(),
    }),
  ),
  login_completed: server(z.object({ method })),
  onboarding_step_viewed: client(z.object({ step, step_name: stepName })),
  onboarding_step_completed: client(
    z.object({
      step,
      step_name: stepName,
      duration_ms: durationMs,
      skipped: z.boolean().optional(),
    }),
  ),
  onboarding_completed: server(
    z.object({
      duration_total_ms: durationMs,
      goal: z.enum(['health', 'productivity', 'learning', 'mindfulness', 'other']),
      has_reminder: z.boolean(),
    }),
  ),
  habit_created: server(
    z.object({
      habit_id: id,
      is_first: z.boolean(),
      frequency,
      has_reminder: z.boolean(),
      habit_count: count,
      created_in: z.enum(['onboarding', 'dashboard']),
    }),
  ),
  checkin_completed: server(
    z.object({
      habit_id: id,
      is_first_ever: z.boolean(),
      streak_length: z.int().positive(),
      frequency,
    }),
  ),
  user_activated: server(
    z.object({
      hours_since_signup: z.number().min(0).max(24),
      habit_id: id,
    }),
  ),

  // ---------------- Engagement and retention ----------------
  session_started: client(
    z.object({
      source: z.enum(['direct', 'reminder_email', 'utm', 'referral']),
      is_authenticated: z.boolean(),
    }),
    DB_ONLY,
  ),
  streak_milestone_reached: server(
    z.object({
      habit_id: id,
      streak_length: z.literal([3, 7, 30, 100]),
    }),
  ),
  habit_archived: server(
    z.object({
      habit_id: id,
      habit_age_days: count,
      total_checkins: count,
      habit_count: count,
    }),
  ),
  insights_viewed: client(z.object({ range: z.enum(['7d', '30d', '90d', 'all']) })),
  export_csv_requested: server(z.object({ row_count: count })),
  reminder_email_clicked: server(
    z.object({
      reminder_type: z.enum(['daily', 'streak_at_risk']),
      habit_id: id.optional(),
    }),
  ),
  friend_invited: server(z.object({ invite_channel: z.enum(['email', 'link']) })),

  // ---------------- Monetization (no billing: Pro is a free upgrade) ----------------
  habit_limit_reached: server(z.object({ habit_count: count, plan_limit: count })),
  upgrade_prompt_viewed: client(
    z.object({
      reason: z.enum(upgradeReasons),
      plan_current: z.enum(['free']),
    }),
  ),
  plan_upgraded: server(
    z.object({
      from_plan: z.enum(['free']),
      to_plan: z.enum(['pro']),
      trigger: z.enum([...upgradeReasons, 'pricing_page']),
      days_since_signup: count,
    }),
  ),
  plan_downgraded: server(
    z.object({
      from_plan: z.enum(['pro']),
      to_plan: z.enum(['free']),
      tenure_days: count,
    }),
  ),
} satisfies Record<string, EventDefinition>;

type Catalog = typeof catalog;
export type EventName = keyof Catalog;
/** Properties as callers pass them (optional fields may be omitted). */
export type EventProps<E extends EventName> = z.input<Catalog[E]['schema']>;
/** Properties after validation and sanitization. */
export type EventProperties<E extends EventName> = z.output<Catalog[E]['schema']>;
export type EventMap = { [K in EventName]: EventProps<K> };

export const eventNames = Object.keys(catalog) as EventName[];

export function isEventName(name: string): name is EventName {
  return Object.hasOwn(catalog, name);
}

export function getEventDefinition(name: EventName): EventDefinition {
  return catalog[name];
}

/** Property keys allowed for an event (the sanitize allow-list). */
export function allowedPropertyKeys(name: EventName): string[] {
  return Object.keys(catalog[name].schema.shape);
}
