import { z } from 'zod';
import { frequencySchema, localDateSchema } from './common';

export const insightsRangeSchema = z.enum(['7d', '30d', '90d', 'all']);
export type InsightsRange = z.infer<typeof insightsRangeSchema>;

export const insightsQuerySchema = z.object({ range: insightsRangeSchema.default('30d') });

/** GET /v1/insights (Pro). Dates are local to the user's time zone. */
export const insightsResponseSchema = z.object({
  range: insightsRangeSchema,
  from: localDateSchema,
  to: localDateSchema,
  totals: z.object({
    checkins: z.int().nonnegative(),
    active_habits: z.int().nonnegative(),
    /** Check-ins ÷ check-ins possible (daily habits: days; weekly: weeks), 0..1. */
    completion_rate: z.number().min(0).max(1),
  }),
  daily: z.array(z.object({ date: localDateSchema, checkins: z.int().nonnegative() })),
  habits: z.array(
    z.object({
      habit_id: z.uuid(),
      name: z.string(),
      frequency: frequencySchema,
      checkins: z.int().nonnegative(),
      completion_rate: z.number().min(0).max(1),
      current_streak: z.int().nonnegative(),
      longest_streak: z.int().nonnegative(),
    }),
  ),
  /** 0 = Monday … 6 = Sunday; null with no check-ins in range. */
  best_weekday: z.int().min(0).max(6).nullable(),
});
export type InsightsResponse = z.infer<typeof insightsResponseSchema>;
