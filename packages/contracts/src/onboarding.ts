import { z } from 'zod';
import { timezoneSchema } from './common';

export const goalSchema = z.enum(['health', 'productivity', 'learning', 'mindfulness', 'other']);
export type Goal = z.infer<typeof goalSchema>;

export const completeOnboardingRequestSchema = z
  .object({
    goal: goalSchema,
    /** Browser time zone; matters for Google signups, which cannot send it at signup. */
    timezone: timezoneSchema.optional(),
  })
  .strict();
export type CompleteOnboardingRequest = z.infer<typeof completeOnboardingRequestSchema>;
