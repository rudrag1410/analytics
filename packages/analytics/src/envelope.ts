import type { EventName, EventProperties } from './events';
import { createId } from './identity';
import type { Envelope, TrackContext, TrackOverrides } from './types';

export function buildEnvelope<E extends EventName>(
  name: E,
  properties: EventProperties<E>,
  ctx: TrackContext,
  overrides: Pick<TrackOverrides, 'eventId' | 'timestamp'> = {},
): Envelope<E> {
  const ts = overrides.timestamp ?? new Date();
  return {
    event_id: overrides.eventId ?? createId(),
    event_name: name,
    timestamp: typeof ts === 'string' ? new Date(ts).toISOString() : ts.toISOString(),
    anonymous_id: ctx.anonymousId ?? null,
    user_id: ctx.userId ?? null,
    session_id: ctx.sessionId ?? null,
    ga_client_id: ctx.gaClientId ?? null,
    ga_session_id: ctx.gaSessionId ?? null,
    source: ctx.source,
    platform: ctx.platform,
    app_version: ctx.appVersion,
    env: ctx.env,
    plan: ctx.plan ?? null,
    properties,
  };
}
