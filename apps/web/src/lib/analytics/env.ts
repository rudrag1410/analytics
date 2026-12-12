import { z } from 'zod';

/**
 * Public analytics config, validated once (AGENTS rule 9). NEXT_PUBLIC_* values are inlined at
 * build time, so each must be referenced literally.
 */
const schema = z.object({
  ga4MeasurementId: z
    .string()
    .regex(/^G-[A-Z0-9]+$/)
    .optional(),
  debug: z.boolean(),
  enabled: z.boolean(),
  appEnv: z.enum(['local', 'staging', 'prod']),
  appVersion: z.string().min(1),
});

const empty = (v: string | undefined) => (v ? v : undefined);

export const analyticsEnv = schema.parse({
  ga4MeasurementId: empty(process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID),
  debug: process.env.NEXT_PUBLIC_ANALYTICS_DEBUG === 'true',
  enabled: process.env.NEXT_PUBLIC_ANALYTICS_ENABLED !== 'false',
  appEnv: empty(process.env.NEXT_PUBLIC_APP_ENV) ?? 'local',
  appVersion: empty(process.env.NEXT_PUBLIC_APP_VERSION) ?? '0.0.0',
});
