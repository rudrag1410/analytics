import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');
const optional = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

/** Dev-only default for REMINDER_LINK_SECRET; refused in production. */
export const DEV_REMINDER_LINK_SECRET = 'dev-only-reminder-link-secret-not-for-production';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ENV: z.enum(['local', 'staging', 'prod']).default('local'),
    APP_VERSION: z.string().default('dev'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.url(),
    /** Allowed CORS origin (the web app). */
    WEB_ORIGIN: z.url().default('http://localhost:3000'),
    SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
    /** scrypt cost as log2(N). 17 = OWASP recommendation; tests lower it for speed. */
    SCRYPT_LOG_N: z.coerce.number().int().min(10).max(20).default(17),
    /** Requests per minute per IP on /auth routes. */
    AUTH_RATE_LIMIT: z.coerce.number().int().positive().default(10),
    /** Google OAuth (optional). When unset, Google sign-in is disabled. */
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    /** Express `trust proxy`: the web app's /v1 rewrite forwards the client IP. */
    TRUST_PROXY: z.string().default('loopback'),
    REDIS_URL: z.url().default('redis://localhost:6379'),
    /** Redis key prefix for the analytics and reminder queues (tests isolate with it). */
    ANALYTICS_QUEUE_PREFIX: z.string().min(1).default('habitloop'),
    /** Requests per minute per IP on POST /analytics/events. */
    INGEST_RATE_LIMIT: z.coerce.number().int().positive().default(120),
    ANALYTICS_ENABLED: bool.default(true),
    ANALYTICS_DEBUG: bool.default(false),

    /**
     * Run the background jobs (analytics forwarders, reminder emails) in this process.
     * On by default: one API process is the whole backend. Turn it off to run more API
     * replicas than job consumers, or in tests that bring their own.
     */
    JOBS_ENABLED: bool.default(true),
    /** Jobs processed in parallel per destination queue. */
    FORWARD_CONCURRENCY: z.coerce.number().int().positive().default(10),
    /** GA4 Measurement Protocol. Without both, GA4 jobs are completed as skipped. */
    GA4_MEASUREMENT_ID: optional,
    GA4_API_SECRET: optional,
    /** e.g. https://region1.google-analytics.com for EU collection. */
    GA4_ENDPOINT: optional,
    /** Validate every hit against /debug/mp/collect first (dev only: doubles the requests). */
    GA4_VALIDATE: bool.default(false),
    /** Reminder emails. Needs an SMTP server; locally Mailpit from infra/compose.yaml. */
    REMINDERS_ENABLED: bool.default(true),
    SMTP_URL: z.url().default('smtp://localhost:1025'),
    MAIL_FROM: z.string().min(3).default('HabitLoop <reminders@habitloop.local>'),
    /** HMAC key for the tracked links in reminder emails. */
    REMINDER_LINK_SECRET: z.string().min(32).default(DEV_REMINDER_LINK_SECRET),
    /** Comma-separated emails allowed on /admin (first-party analytics dashboard). */
    ADMIN_EMAILS: z
      .string()
      .default('')
      .transform((v) =>
        v
          .split(',')
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ),
  })
  .refine(
    (env) => env.NODE_ENV !== 'production' || env.REMINDER_LINK_SECRET !== DEV_REMINDER_LINK_SECRET,
    { path: ['REMINDER_LINK_SECRET'], message: 'set a real secret in production' },
  );

export type Env = z.infer<typeof envSchema>;

export const isGoogleConfigured = (env: Env): boolean =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const ENV = Symbol('ENV');

/** Load the repo-root .env in local development (Node's built-in loader; never overrides). */
export function loadDotEnv(): void {
  if (process.env.NODE_ENV === 'production') return;
  const file = resolve(__dirname, '../../../../.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Validate process.env at boot; exits with a readable message on bad config. */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // `KEY=` (blank, as copied from .env.example) means "not set": use the default / leave it off.
  const defined = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''));
  const result = envSchema.safeParse(defined);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join('\n')}`);
  }
  return result.data;
}
