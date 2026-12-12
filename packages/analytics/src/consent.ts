import { catalog, type EventName, type Source } from './events';
import type { DestinationKind } from './types';

/**
 * Consent state (docs/ANALYTICS.md §7). `analytics` gates GA4 and the first-party copy of client
 * events. `marketing` only drives Google Consent Mode ad signals (no ad destinations exist).
 */
export interface ConsentState {
  analytics: boolean;
  marketing: boolean;
}

export const DENIED_CONSENT: ConsentState = Object.freeze({ analytics: false, marketing: false });
export const GRANTED_CONSENT: ConsentState = Object.freeze({ analytics: true, marketing: true });

export const CONSENT_COOKIE = 'hl_consent';
export const CONSENT_MAX_AGE_DAYS = 180;
const CONSENT_VERSION = 1;

interface StoredConsent extends ConsentState {
  v: number;
  updated_at: string;
}

export function serializeConsent(consent: ConsentState, now: Date = new Date()): string {
  const stored: StoredConsent = {
    v: CONSENT_VERSION,
    analytics: consent.analytics,
    marketing: consent.marketing,
    updated_at: now.toISOString(),
  };
  return encodeURIComponent(JSON.stringify(stored));
}

/** Returns null when there is no valid choice yet (show the banner; treat as denied). */
export function parseConsent(cookieValue: string | null | undefined): ConsentState | null {
  if (!cookieValue) return null;
  try {
    const raw: unknown = JSON.parse(decodeURIComponent(cookieValue));
    if (
      typeof raw === 'object' &&
      raw !== null &&
      (raw as StoredConsent).v === CONSENT_VERSION &&
      typeof (raw as StoredConsent).analytics === 'boolean' &&
      typeof (raw as StoredConsent).marketing === 'boolean'
    ) {
      const { analytics, marketing } = raw as StoredConsent;
      return { analytics, marketing };
    }
  } catch {
    // fall through: malformed cookie counts as no choice
  }
  return null;
}

export type GoogleConsentValue = 'granted' | 'denied';
export interface GoogleConsentMode {
  analytics_storage: GoogleConsentValue;
  ad_storage: GoogleConsentValue;
  ad_user_data: GoogleConsentValue;
  ad_personalization: GoogleConsentValue;
}

/** Google Consent Mode v2 defaults: everything denied until the user chooses. */
export const GOOGLE_CONSENT_DEFAULTS: GoogleConsentMode = Object.freeze({
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
});

export function toGoogleConsentMode(consent: ConsentState): GoogleConsentMode {
  const v = (granted: boolean): GoogleConsentValue => (granted ? 'granted' : 'denied');
  return {
    analytics_storage: v(consent.analytics),
    ad_storage: v(consent.marketing),
    ad_user_data: v(consent.marketing),
    ad_personalization: v(consent.marketing),
  };
}

/**
 * The single routing + consent rule (TRACKING_PLAN §3 and §8):
 * - debug destinations see everything (they never leave the process);
 * - an event only goes to destinations listed for it in the plan;
 * - with analytics consent, everything listed is delivered;
 * - without it, only the DB receives server events and consent-exempt events.
 */
export function isDeliveryAllowed(args: {
  kind: DestinationKind;
  event: EventName;
  source: Source;
  consent: ConsentState;
}): boolean {
  const { kind, event, source, consent } = args;
  if (kind === 'debug') return true;
  const def = catalog[event];
  if (!(def.destinations as readonly string[]).includes(kind)) return false;
  if (consent.analytics) return true;
  if (kind !== 'db') return false;
  return source === 'server' || ('consentExempt' in def && def.consentExempt === true);
}

/** identify() only reaches vendors with analytics consent. */
export function isIdentifyAllowed(kind: DestinationKind, consent: ConsentState): boolean {
  return kind === 'debug' || kind === 'db' || consent.analytics;
}
