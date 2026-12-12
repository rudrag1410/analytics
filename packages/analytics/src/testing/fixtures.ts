import type { EventMap } from '../events';
import type { TrackContext } from '../types';

export const USER_ID = '4f1c2d3e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
export const HABIT_ID = '9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
export const ANON_ID = '11111111-2222-4333-8444-555555555555';

export const clientContext: TrackContext = {
  source: 'client',
  platform: 'web',
  appVersion: 'test',
  env: 'local',
  anonymousId: ANON_ID,
  sessionId: 's-1',
};

export const serverContext: TrackContext = {
  source: 'server',
  platform: 'api',
  appVersion: 'test',
  env: 'local',
};

/** One valid payload per event. Typed as EventMap, so adding an event forces a fixture. */
export const validProps: EventMap = {
  page_viewed: { path: '/', title: 'HabitLoop', utm_source: 'newsletter' },
  cta_clicked: { cta_id: 'hero_start_free', location: 'hero', label: 'Start free' },
  pricing_viewed: { plan_shown: 'all' },
  signup_started: { method: 'email' },
  signup_submitted: { method: 'google' },
  consent_updated: { analytics: true, marketing: false, action: 'customize' },
  signup_completed: { method: 'email', first_touch_source: 'newsletter' },
  login_completed: { method: 'email' },
  onboarding_step_viewed: { step: 1, step_name: 'pick_goal' },
  onboarding_step_completed: {
    step: 3,
    step_name: 'set_reminder',
    duration_ms: 4200,
    skipped: true,
  },
  onboarding_completed: { duration_total_ms: 90_000, goal: 'health', has_reminder: true },
  habit_created: {
    habit_id: HABIT_ID,
    is_first: true,
    frequency: 'daily',
    has_reminder: false,
    habit_count: 1,
    created_in: 'onboarding',
  },
  checkin_completed: {
    habit_id: HABIT_ID,
    is_first_ever: true,
    streak_length: 1,
    frequency: 'daily',
  },
  user_activated: { hours_since_signup: 2.5, habit_id: HABIT_ID },
  session_started: { source: 'direct', is_authenticated: false },
  streak_milestone_reached: { habit_id: HABIT_ID, streak_length: 7 },
  habit_archived: { habit_id: HABIT_ID, habit_age_days: 12, total_checkins: 9, habit_count: 2 },
  insights_viewed: { range: '30d' },
  export_csv_requested: { row_count: 120 },
  reminder_email_clicked: { reminder_type: 'daily' },
  friend_invited: { invite_channel: 'link' },
  habit_limit_reached: { habit_count: 3, plan_limit: 3 },
  upgrade_prompt_viewed: { reason: 'habit_limit', plan_current: 'free' },
  plan_upgraded: {
    from_plan: 'free',
    to_plan: 'pro',
    trigger: 'habit_limit',
    days_since_signup: 3,
  },
  plan_downgraded: { from_plan: 'pro', to_plan: 'free', tenure_days: 30 },
};
