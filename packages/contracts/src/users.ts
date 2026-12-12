import { z } from 'zod';
import { planSchema, timezoneSchema } from './common';
import { goalSchema } from './onboarding';

export const meResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string().nullable(),
  plan: planSchema,
  timezone: z.string(),
  analytics_consent: z.boolean(),
  email_reminders: z.boolean(),
  onboarded: z.boolean(),
  goal: goalSchema.nullable(),
  created_at: z.iso.datetime(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const updateMeRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(80).nullable(),
    timezone: timezoneSchema,
    analytics_consent: z.boolean(),
    email_reminders: z.boolean(),
  })
  .partial()
  .strict();
export type UpdateMeRequest = z.infer<typeof updateMeRequestSchema>;
