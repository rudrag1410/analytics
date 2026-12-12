import { z } from 'zod';

/**
 * User properties (docs/TRACKING_PLAN.md §5). Never email, name, phone or user-typed free text.
 * Unknown keys are stripped.
 */
export const userPropertiesSchema = z
  .object({
    signup_date: z.iso.date(),
    signup_method: z.enum(['email', 'google']),
    plan: z.enum(['free', 'pro']),
    first_touch_source: z.string(),
    first_touch_medium: z.string(),
    first_touch_campaign: z.string(),
    last_touch_source: z.string(),
    last_touch_campaign: z.string(),
    habit_count: z.int().nonnegative(),
    onboarding_completed: z.boolean(),
    activated: z.boolean(),
    longest_streak: z.int().nonnegative(),
    country: z.string().regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2'),
  })
  .partial();

export type UserTraits = z.output<typeof userPropertiesSchema>;
