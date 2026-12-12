import { describe, expect, it } from 'vitest';
import {
  DENIED_CONSENT,
  GOOGLE_CONSENT_DEFAULTS,
  GRANTED_CONSENT,
  isDeliveryAllowed,
  isIdentifyAllowed,
  parseConsent,
  serializeConsent,
  toGoogleConsentMode,
} from './consent';

describe('consent cookie', () => {
  it('round-trips', () => {
    const value = serializeConsent({ analytics: true, marketing: false });
    expect(parseConsent(value)).toEqual({ analytics: true, marketing: false });
  });

  it('treats missing, malformed or outdated cookies as no choice', () => {
    expect(parseConsent(undefined)).toBeNull();
    expect(parseConsent('garbage%')).toBeNull();
    expect(parseConsent(encodeURIComponent(JSON.stringify({ v: 0, analytics: true })))).toBeNull();
  });
});

describe('Google Consent Mode v2', () => {
  it('defaults everything to denied', () => {
    expect(Object.values(GOOGLE_CONSENT_DEFAULTS)).toEqual([
      'denied',
      'denied',
      'denied',
      'denied',
    ]);
  });

  it('maps analytics and marketing separately', () => {
    expect(toGoogleConsentMode({ analytics: true, marketing: false })).toEqual({
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  });
});

describe('isDeliveryAllowed', () => {
  const allowed = (
    kind: Parameters<typeof isDeliveryAllowed>[0]['kind'],
    event: Parameters<typeof isDeliveryAllowed>[0]['event'],
    source: 'client' | 'server',
    consent = DENIED_CONSENT,
  ) => isDeliveryAllowed({ kind, event, source, consent });

  it('blocks vendors without consent', () => {
    expect(allowed('ga4', 'page_viewed', 'client')).toBe(false);
    expect(allowed('ga4', 'signup_completed', 'server')).toBe(false);
  });

  it('blocks the first-party copy of client events without consent', () => {
    expect(allowed('db', 'page_viewed', 'client')).toBe(false);
  });

  it('always records server events and consent choices in the DB', () => {
    expect(allowed('db', 'plan_upgraded', 'server')).toBe(true);
    expect(allowed('db', 'consent_updated', 'client')).toBe(true);
  });

  it('delivers with consent, but only to destinations the plan lists', () => {
    expect(allowed('ga4', 'page_viewed', 'client', GRANTED_CONSENT)).toBe(true);
    expect(allowed('ga4', 'session_started', 'client', GRANTED_CONSENT)).toBe(false);
    expect(allowed('ga4', 'consent_updated', 'client', GRANTED_CONSENT)).toBe(false);
  });

  it('debug destinations see everything', () => {
    expect(allowed('debug', 'page_viewed', 'client')).toBe(true);
  });

  it('identify reaches vendors only with consent', () => {
    expect(isIdentifyAllowed('ga4', DENIED_CONSENT)).toBe(false);
    expect(isIdentifyAllowed('ga4', GRANTED_CONSENT)).toBe(true);
    expect(isIdentifyAllowed('db', DENIED_CONSENT)).toBe(true);
  });
});
