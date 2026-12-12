import { z } from 'zod';
import { timezoneSchema } from './common';
import { meResponseSchema } from './users';

const utmTouchSchema = z
  .object({
    source: z.string().max(100),
    medium: z.string().max(100),
    campaign: z.string().max(100),
    content: z.string().max(100),
    term: z.string().max(100),
  })
  .partial()
  .strict();
export type UtmTouch = z.infer<typeof utmTouchSchema>;

/** From the hl_utm / hl_utm_last cookies (TRACKING_PLAN §6). */
export const attributionSchema = z
  .object({
    first_touch: utmTouchSchema.optional(),
    last_touch: utmTouchSchema.optional(),
  })
  .strict();
export type Attribution = z.infer<typeof attributionSchema>;

export const passwordSchema = z
  .string()
  .min(10, 'At least 10 characters')
  .max(128, 'At most 128 characters');

export const signupRequestSchema = z
  .object({
    email: z.email().max(254),
    password: passwordSchema,
    name: z.string().trim().min(1).max(80).optional(),
    timezone: timezoneSchema.optional(),
    analytics_consent: z.boolean().default(false),
    attribution: attributionSchema.optional(),
  })
  .strict();
export type SignupRequest = z.input<typeof signupRequestSchema>;

export const loginRequestSchema = z
  .object({
    email: z.email(),
    password: z.string().min(1).max(128),
    attribution: attributionSchema.optional(),
  })
  .strict();
export type LoginRequest = z.input<typeof loginRequestSchema>;

export const authResponseSchema = z.object({ user: meResponseSchema });
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const authProvidersResponseSchema = z.object({ google: z.boolean() });
export type AuthProvidersResponse = z.infer<typeof authProvidersResponseSchema>;

/** First-party cookies holding UTM touches as URL-encoded JSON (TRACKING_PLAN §6). */
export const UTM_FIRST_TOUCH_COOKIE = 'hl_utm';
export const UTM_LAST_TOUCH_COOKIE = 'hl_utm_last';

/** Parse a UTM cookie leniently: anything malformed counts as absent. */
export function parseUtmCookie(value: string | undefined): UtmTouch | undefined {
  if (!value) return undefined;
  try {
    const parsed = utmTouchSchema.safeParse(JSON.parse(decodeURIComponent(value)));
    return parsed.success && Object.keys(parsed.data).length > 0 ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
