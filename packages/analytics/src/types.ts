import type { ConsentState } from './consent';
import type { EventName, EventProperties, Source, VendorKind } from './events';

export type { Source, VendorKind } from './events';
export type Platform = 'web' | 'api';
export type AppEnv = 'local' | 'staging' | 'prod';
export type Plan = 'free' | 'pro';
/** `debug` destinations (console, in-memory, noop) see every event; they never leave the process. */
export type DestinationKind = VendorKind | 'debug';

/** Standard envelope added to every event (docs/TRACKING_PLAN.md §2). */
export interface Envelope<E extends EventName = EventName> {
  event_id: string;
  event_name: E;
  timestamp: string;
  anonymous_id: string | null;
  user_id: string | null;
  session_id: string | null;
  ga_client_id: string | null;
  ga_session_id: string | null;
  source: Source;
  platform: Platform;
  app_version: string;
  env: AppEnv;
  plan: Plan | null;
  properties: EventProperties<E>;
}

export interface Destination {
  /** Human-readable name for logs. */
  name: string;
  kind: DestinationKind;
  handle(envelope: Envelope): Promise<void> | void;
  identify?(userId: string, traits: UserTraits): Promise<void> | void;
  reset?(): void;
  /** Consent changed (browser destinations load, pause or clean up their SDK). */
  consentChanged?(consent: ConsentState): void;
}

/** Context the tracker stamps onto envelopes. */
export interface TrackContext {
  source: Source;
  platform: Platform;
  appVersion: string;
  env: AppEnv;
  anonymousId?: string | null;
  userId?: string | null;
  sessionId?: string | null;
  gaClientId?: string | null;
  gaSessionId?: string | null;
  plan?: Plan | null;
}

/** Per-call overrides, e.g. the request's user on the server or a Stripe-derived event id. */
export interface TrackOverrides extends Partial<TrackContext> {
  eventId?: string;
  timestamp?: Date | string;
  /** Server-side: the consent of the user the event is about (User.analyticsConsent). */
  consent?: ConsentState;
}

import type { UserTraits } from './user-properties';
export type { UserTraits };
