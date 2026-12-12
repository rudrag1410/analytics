import { z } from 'zod';

export const FREE_HABIT_LIMIT = 3;
export const STREAK_MILESTONES = [3, 7, 30, 100] as const;

export const planSchema = z.enum(['free', 'pro']);
export type Plan = z.infer<typeof planSchema>;

export const frequencySchema = z.enum(['daily', 'weekly']);
export type Frequency = z.infer<typeof frequencySchema>;

/** YYYY-MM-DD local calendar date. */
export const localDateSchema = z.iso.date();

/** IANA time zone accepted by Intl (e.g. "Europe/Berlin"). */
export const timezoneSchema = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Unknown IANA time zone');

/** Local time "HH:mm" (24h). */
export const reminderTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');

/** Request headers the web app sends so server events join the browser's identity (docs/ANALYTICS.md §8). */
export const ANALYTICS_HEADERS = {
  anonymousId: 'x-hl-anonymous-id',
  sessionId: 'x-hl-session-id',
  gaClientId: 'x-hl-ga-client-id',
  gaSessionId: 'x-hl-ga-session-id',
} as const;
