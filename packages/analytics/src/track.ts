import { DENIED_CONSENT, isDeliveryAllowed, isIdentifyAllowed, type ConsentState } from './consent';
import { buildEnvelope } from './envelope';
import { AnalyticsError } from './errors';
import {
  allowedPropertyKeys,
  catalog,
  isEventName,
  type EventName,
  type EventProperties,
  type EventProps,
} from './events';
import { isInternalUserId, isUuid } from './identity';
import { sanitizeProperties, unknownKeys } from './sanitize';
import type { Destination, Envelope, TrackContext, TrackOverrides } from './types';
import { userPropertiesSchema, type UserTraits } from './user-properties';

export interface AnalyticsErrorInfo {
  event?: string;
  destination?: string;
}

export interface TrackerOptions {
  destinations: Destination[];
  /** Base context stamped on every envelope (read on every call, so it can change). */
  context: () => TrackContext;
  /** Current consent. Defaults to denied. Server code passes per-user consent via overrides. */
  consent?: () => ConsentState;
  /** `ANALYTICS_ENABLED`. When false nothing is delivered and track() returns null. */
  enabled?: boolean;
  /**
   * Strict mode (tests, local dev): invalid calls throw so bugs surface immediately.
   * Otherwise (default, production) they are reported to `onError` and dropped.
   * Destination failures never throw, in either mode.
   */
  strict?: boolean;
  onError?: (error: unknown, info: AnalyticsErrorInfo) => void;
}

const defaultOnError = (error: unknown, info: AnalyticsErrorInfo) => {
  console.warn('[analytics]', info, error);
};

/**
 * The one way to emit analytics events. Validates against the catalog, sanitizes, builds the
 * envelope and fans out to every destination the plan and consent allow.
 */
export class Tracker {
  private readonly pending = new Set<Promise<unknown>>();
  private readonly onError: NonNullable<TrackerOptions['onError']>;

  constructor(private readonly options: TrackerOptions) {
    this.onError = options.onError ?? defaultOnError;
  }

  get enabled(): boolean {
    return this.options.enabled ?? true;
  }

  /**
   * Track an event. Returns the delivered envelope (server code enqueues it), or null when the
   * call was invalid (non-strict) or analytics is disabled. Never blocks on destinations.
   */
  track<E extends EventName>(
    name: E,
    props: EventProps<E>,
    overrides: TrackOverrides = {},
  ): Envelope<E> | null {
    let envelope: Envelope<E>;
    try {
      envelope = this.prepare(name, props, overrides);
    } catch (error) {
      if (this.options.strict) throw error;
      this.onError(error, { event: String(name) });
      return null;
    }
    if (!this.enabled) return null;
    this.deliver(envelope, overrides.consent ?? this.currentConsent());
    return envelope;
  }

  /** Validate and build an envelope without delivering it (used by the API ingest endpoint). */
  prepare<E extends EventName>(
    name: E,
    props: EventProps<E>,
    overrides: TrackOverrides = {},
  ): Envelope<E> {
    if (!isEventName(name)) {
      throw new AnalyticsError('unknown_event', `Unknown event "${String(name)}"`);
    }
    const def = catalog[name];
    const { eventId, timestamp, consent: _consent, ...ctxOverrides } = overrides;
    const ctx: TrackContext = { ...this.options.context(), ...ctxOverrides };

    if (ctx.source !== def.source) {
      throw new AnalyticsError(
        'source_mismatch',
        `"${name}" is a ${def.source} event and cannot be sent from the ${ctx.source}`,
      );
    }
    if (ctx.userId != null && !isInternalUserId(ctx.userId)) {
      throw new AnalyticsError('invalid_user_id', 'user_id must be the internal user UUID');
    }
    if (eventId !== undefined && !isUuid(eventId)) {
      throw new AnalyticsError('invalid_event_id', 'event_id must be a UUID');
    }

    const allowed = allowedPropertyKeys(name);
    const extra = unknownKeys(props as object, allowed);
    if (extra.length > 0) {
      this.onError(new AnalyticsError('invalid_properties', `Dropped unknown keys: ${extra}`), {
        event: name,
      });
    }

    const parsed = def.schema.safeParse(props);
    if (!parsed.success) {
      throw new AnalyticsError(
        'invalid_properties',
        `Invalid properties for "${name}"`,
        parsed.error.issues,
      );
    }
    const properties = sanitizeProperties(
      parsed.data as Record<string, unknown>,
      allowed,
    ) as EventProperties<E>;

    return buildEnvelope(name, properties, ctx, { eventId, timestamp });
  }

  /** Associate future events with the internal user id and set user properties. */
  identify(userId: string, traits: UserTraits = {}, consent?: ConsentState): void {
    try {
      if (!isInternalUserId(userId)) {
        throw new AnalyticsError('invalid_user_id', 'identify() requires the internal user UUID');
      }
      const parsed = userPropertiesSchema.safeParse(traits);
      if (!parsed.success) {
        throw new AnalyticsError('invalid_properties', 'Invalid user traits', parsed.error.issues);
      }
      if (!this.enabled) return;
      const c = consent ?? this.currentConsent();
      for (const d of this.options.destinations) {
        if (!d.identify || !isIdentifyAllowed(d.kind, c)) continue;
        this.run(d, () => d.identify!(userId, parsed.data));
      }
    } catch (error) {
      if (this.options.strict) throw error;
      this.onError(error, {});
    }
  }

  /** Logout: forget the user in every destination. */
  reset(): void {
    for (const d of this.options.destinations) {
      if (d.reset) this.run(d, () => d.reset!());
    }
  }

  /** Tell destinations the consent changed (call before tracking under the new consent). */
  applyConsent(consent: ConsentState): void {
    if (!this.enabled) return;
    for (const d of this.options.destinations) {
      if (d.consentChanged) this.run(d, () => d.consentChanged!(consent));
    }
  }

  /** Wait for in-flight destination calls (tests, graceful shutdown). */
  async flush(): Promise<void> {
    while (this.pending.size > 0) {
      await Promise.allSettled([...this.pending]);
    }
  }

  private currentConsent(): ConsentState {
    return this.options.consent?.() ?? DENIED_CONSENT;
  }

  private deliver(envelope: Envelope, consent: ConsentState): void {
    for (const d of this.options.destinations) {
      const allowed = isDeliveryAllowed({
        kind: d.kind,
        event: envelope.event_name,
        source: envelope.source,
        consent,
      });
      if (allowed) this.run(d, () => d.handle(envelope), envelope.event_name);
    }
  }

  /** Run a destination call in isolation: sync throws and async rejections are both contained. */
  private run(d: Destination, fn: () => Promise<void> | void, event?: string): void {
    const report = (error: unknown) =>
      this.onError(new AnalyticsError('destination_failed', `${d.name} failed`, error), {
        event,
        destination: d.name,
      });
    try {
      const result = fn();
      if (result && typeof result.then === 'function') {
        const p = result.catch(report).finally(() => this.pending.delete(p));
        this.pending.add(p);
      }
    } catch (error) {
      report(error);
    }
  }
}
