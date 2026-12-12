import { z } from 'zod';
import { frequencySchema, localDateSchema, reminderTimeSchema } from './common';

export const habitResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  frequency: frequencySchema,
  reminder_at: z.string().nullable(),
  current_streak: z.int().nonnegative(),
  longest_streak: z.int().nonnegative(),
  /** Checked in for today (daily) or this ISO week (weekly), in the user's time zone. */
  done_for_period: z.boolean(),
  last_checkin_date: localDateSchema.nullable(),
  created_at: z.iso.datetime(),
});
export type HabitResponse = z.infer<typeof habitResponseSchema>;

export const habitListResponseSchema = z.object({ habits: z.array(habitResponseSchema) });
export type HabitListResponse = z.infer<typeof habitListResponseSchema>;

export const createHabitRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    frequency: frequencySchema.default('daily'),
    reminder_at: reminderTimeSchema.nullable().optional(),
    /** Analytics only: where the habit was created. */
    created_in: z.enum(['onboarding', 'dashboard']).default('dashboard'),
  })
  .strict();
export type CreateHabitRequest = z.input<typeof createHabitRequestSchema>;

export const updateHabitRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    frequency: frequencySchema,
    reminder_at: reminderTimeSchema.nullable(),
  })
  .partial()
  .strict();
export type UpdateHabitRequest = z.infer<typeof updateHabitRequestSchema>;

export const checkinRequestSchema = z
  .object({
    /** Defaults to today in the user's time zone. Only today or yesterday are accepted. */
    date: localDateSchema.optional(),
  })
  .strict();
export type CheckinRequest = z.input<typeof checkinRequestSchema>;

export const checkinResponseSchema = z.object({
  checkin: z.object({ id: z.uuid(), date: localDateSchema }),
  habit: habitResponseSchema,
  /** Milestone reached by this check-in for the first time, if any. */
  milestone: z.int().nullable(),
});
export type CheckinResponse = z.infer<typeof checkinResponseSchema>;
