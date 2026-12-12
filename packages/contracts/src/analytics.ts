import { z } from 'zod';

/** POST /v1/analytics/events: at most this many events per request. */
export const INGEST_MAX_EVENTS = 50;

/**
 * One client event as the browser's first-party destination sends it (the envelope). The server
 * re-validates name, source and properties against the catalog and ignores client-claimed identity
 * (`user_id`, `plan`, `env`, `source`): those come from the session and the server's own config.
 */
export const ingestEventSchema = z.object({
  event_id: z.uuid(),
  event_name: z.string().min(1).max(64),
  timestamp: z.iso.datetime(),
  properties: z.record(z.string(), z.unknown()),
  anonymous_id: z.uuid().nullish(),
  session_id: z.string().max(64).nullish(),
  ga_client_id: z
    .string()
    .regex(/^\d+\.\d+$/)
    .nullish(),
  ga_session_id: z.string().regex(/^\d+$/).nullish(),
  app_version: z.string().max(40).optional(),
});
export type IngestEvent = z.infer<typeof ingestEventSchema>;

export const ingestRequestSchema = z.object({
  events: z.array(ingestEventSchema).min(1).max(INGEST_MAX_EVENTS),
});
export type IngestRequest = z.infer<typeof ingestRequestSchema>;

export const ingestRejectionCodeSchema = z.enum([
  'unknown_event',
  'source_mismatch',
  'invalid_properties',
  'no_consent',
  'invalid',
]);

export const ingestResponseSchema = z.object({
  accepted: z.int().nonnegative(),
  rejected: z.array(z.object({ index: z.int(), code: ingestRejectionCodeSchema })),
});
export type IngestResponse = z.infer<typeof ingestResponseSchema>;
