import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import {
  AnalyticsError,
  catalog,
  DENIED_CONSENT,
  isEventName,
  Tracker,
  type ConsentState,
  type Destination,
  type EventName,
  type EventProps,
  type UserTraits,
} from '@habitloop/analytics';
import type { IngestEvent, IngestResponse } from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { Clock } from '../../common/clock';
import type { RequestAnalytics } from '../../common/request-context';
import { ENV, type Env } from '../../config/env';

export const ANALYTICS_DESTINATIONS = Symbol('ANALYTICS_DESTINATIONS');

/** Who an event is about: the user row plus the browser identity from request headers. */
export interface Actor {
  user: Pick<User, 'id' | 'plan' | 'analyticsConsent' | 'gaClientId'>;
  request?: RequestAnalytics;
}

/** Client timestamps outside this window are replaced by the receive time (bad device clocks). */
const MAX_CLIENT_AGE_MS = 7 * 24 * 3600 * 1000;
const MAX_CLIENT_SKEW_MS = 5 * 60 * 1000;

const planOf = (user: Pick<User, 'plan'>) => (user.plan === 'PRO' ? 'pro' : 'free');

/**
 * Server-side tracking (business-critical events) and the first-party ingest of client events.
 * Consent for server events comes from the user row; for ingested client events, from the
 * request's `hl_consent` cookie.
 */
@Injectable()
export class AnalyticsService implements OnApplicationShutdown {
  private readonly tracker: Tracker;
  /** Client events: only the DB copy (the browser already sent them to GA4). */
  private readonly ingestTracker: Tracker;
  private readonly logger = new Logger('Analytics');

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(ANALYTICS_DESTINATIONS) private readonly destinations: Destination[],
    private readonly clock: Clock,
  ) {
    const onError = (error: unknown, info: object) =>
      this.logger.warn({ ...info, error: String(error) });
    this.tracker = new Tracker({
      destinations,
      context: () => ({
        source: 'server',
        platform: 'api',
        appVersion: env.APP_VERSION,
        env: env.APP_ENV,
      }),
      enabled: env.ANALYTICS_ENABLED,
      // Surface catalog/schema bugs in dev and tests; never fail a request in production.
      strict: env.NODE_ENV !== 'production',
      onError,
    });
    this.ingestTracker = new Tracker({
      destinations: destinations.filter((d) => d.kind === 'db' || d.kind === 'debug'),
      context: () => ({
        source: 'client',
        platform: 'web',
        appVersion: 'unknown',
        env: env.APP_ENV,
      }),
      enabled: env.ANALYTICS_ENABLED,
      strict: true, // invalid client events are rejected per event, never thrown out of ingest()
      onError,
    });
  }

  track<E extends EventName>(name: E, props: EventProps<E>, actor: Actor): void {
    const { user, request } = actor;
    this.tracker.track(name, props, {
      userId: user.id,
      plan: planOf(user),
      anonymousId: request?.anonymousId ?? null,
      sessionId: request?.sessionId ?? null,
      gaClientId: request?.gaClientId ?? user.gaClientId ?? null,
      gaSessionId: request?.gaSessionId ?? null,
      consent: { analytics: user.analyticsConsent, marketing: false },
    });
  }

  identify(actor: Actor, traits: UserTraits): void {
    this.tracker.identify(actor.user.id, traits, {
      analytics: actor.user.analyticsConsent,
      marketing: false,
    });
  }

  /**
   * POST /analytics/events. Each event is checked on its own: unknown names, server-only events,
   * invalid properties and events without consent are rejected; the rest go to the DB queue.
   * Identity is never taken from the payload: `user_id` and `plan` come from the session.
   */
  ingest(
    events: IngestEvent[],
    ctx: { user: Pick<User, 'id' | 'plan'> | null; consent: ConsentState | null },
  ): IngestResponse {
    const consent = ctx.consent ?? DENIED_CONSENT;
    const now = this.clock.now().getTime();
    const rejected: IngestResponse['rejected'] = [];
    let accepted = 0;

    events.forEach((e, index) => {
      if (
        isEventName(e.event_name) &&
        !consent.analytics &&
        !('consentExempt' in catalog[e.event_name])
      ) {
        rejected.push({ index, code: 'no_consent' });
        return;
      }
      const ts = Date.parse(e.timestamp);
      const timestamp =
        ts > now - MAX_CLIENT_AGE_MS && ts < now + MAX_CLIENT_SKEW_MS
          ? new Date(ts)
          : new Date(now);
      try {
        this.ingestTracker.track(e.event_name as EventName, e.properties as never, {
          eventId: e.event_id,
          timestamp,
          anonymousId: e.anonymous_id ?? null,
          sessionId: e.session_id ?? null,
          gaClientId: e.ga_client_id ?? null,
          gaSessionId: e.ga_session_id ?? null,
          appVersion: e.app_version ?? 'unknown',
          userId: ctx.user?.id ?? null,
          plan: ctx.user ? planOf(ctx.user) : null,
          consent,
        });
        accepted += 1;
      } catch (error) {
        const code = error instanceof AnalyticsError ? error.code : 'invalid';
        rejected.push({
          index,
          code:
            code === 'unknown_event' || code === 'source_mismatch' || code === 'invalid_properties'
              ? code
              : 'invalid',
        });
      }
    });
    return { accepted, rejected };
  }

  async flush(): Promise<void> {
    await Promise.all([this.tracker.flush(), this.ingestTracker.flush()]);
  }

  /** Let in-flight enqueues finish, then close the queue connections. */
  async onApplicationShutdown(): Promise<void> {
    await this.flush();
    await Promise.all(
      this.destinations.map((d) =>
        (d as { close?: () => Promise<void> }).close?.().catch(() => undefined),
      ),
    );
  }
}
