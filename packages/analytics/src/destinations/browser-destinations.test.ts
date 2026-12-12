import { describe, expect, it, vi } from 'vitest';
import { DENIED_CONSENT, GRANTED_CONSENT } from '../consent';
import { buildEnvelope } from '../envelope';
import { Tracker } from '../track';
import { clientContext, USER_ID } from '../testing/fixtures';
import { Ga4ClientDestination, type GtagWindow } from './ga4.client';

const MEASUREMENT_ID = 'G-TEST123';
const pageView = buildEnvelope(
  'page_viewed',
  { path: '/pricing', utm_source: 'newsletter' },
  { ...clientContext, sessionId: 's-1' },
  { eventId: '0b6c4c1e-5d5c-4f61-9a43-1f1f6f0c1a11', timestamp: '2026-12-11T10:00:00.000Z' },
);

function setupGa4() {
  const win: GtagWindow = {};
  const loadScript = vi.fn();
  const ga4 = new Ga4ClientDestination({
    measurementId: MEASUREMENT_ID,
    origin: 'https://habitloop.test',
    window: win,
    loadScript,
  });
  const calls = () => win.dataLayer!.map((args) => Array.from(args as ArrayLike<unknown>));
  return { ga4, win, loadScript, calls };
}

describe('Ga4ClientDestination', () => {
  it('queues Consent Mode v2 defaults (all denied) and loads nothing before consent', () => {
    const { calls, loadScript } = setupGa4();
    expect(calls()).toEqual([
      [
        'consent',
        'default',
        {
          analytics_storage: 'denied',
          ad_storage: 'denied',
          ad_user_data: 'denied',
          ad_personalization: 'denied',
          wait_for_update: 500,
        },
      ],
    ]);
    expect(loadScript).not.toHaveBeenCalled();
  });

  it('pushes Arguments objects, as gtag.js requires', () => {
    const { win } = setupGa4();
    expect(Array.isArray(win.dataLayer![0])).toBe(false);
    expect(Object.prototype.toString.call(win.dataLayer![0])).toBe('[object Arguments]');
  });

  it('loads gtag.js once on grant, with page views and Google signals off', () => {
    const { ga4, loadScript, calls, win } = setupGa4();
    ga4.consentChanged({ analytics: true, marketing: false });
    ga4.consentChanged({ analytics: true, marketing: false });
    expect(loadScript).toHaveBeenCalledTimes(1);
    expect(loadScript).toHaveBeenCalledWith(
      'https://www.googletagmanager.com/gtag/js?id=G-TEST123',
    );
    expect(calls()).toContainEqual([
      'consent',
      'update',
      {
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      },
    ]);
    expect(calls()).toContainEqual([
      'config',
      MEASUREMENT_ID,
      {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      },
    ]);
    expect(win[`ga-disable-${MEASUREMENT_ID}`]).toBe(false);
  });

  it('on revoke updates consent and sets the GA disable flag', () => {
    const { ga4, calls, win } = setupGa4();
    ga4.consentChanged(GRANTED_CONSENT);
    ga4.consentChanged(DENIED_CONSENT);
    expect(calls().at(-1)).toEqual([
      'consent',
      'update',
      expect.objectContaining({ analytics_storage: 'denied' }),
    ]);
    expect(win[`ga-disable-${MEASUREMENT_ID}`]).toBe(true);
  });

  it('sends mapped events with page_location rebuilt from origin + path + UTMs', () => {
    const { ga4, calls } = setupGa4();
    ga4.handle(pageView);
    expect(calls().at(-1)).toEqual([
      'event',
      'page_view',
      {
        page_location: 'https://habitloop.test/pricing?utm_source=newsletter',
        send_to: MEASUREMENT_ID,
      },
    ]);
  });

  it('identify sets user_id and only GA4 user properties; reset clears user_id', () => {
    const { ga4, calls } = setupGa4();
    ga4.identify(USER_ID, { plan: 'free', signup_method: 'email' });
    expect(calls().slice(-2)).toEqual([
      ['set', { user_id: USER_ID }],
      ['set', 'user_properties', { plan: 'free' }],
    ]);
    ga4.reset();
    expect(calls().at(-1)).toEqual(['set', { user_id: null }]);
  });
});

describe('Tracker.applyConsent', () => {
  it('notifies destinations and contains failures', () => {
    const consentChanged = vi.fn();
    const broken = {
      name: 'broken',
      kind: 'ga4' as const,
      handle: vi.fn(),
      consentChanged: () => {
        throw new Error('boom');
      },
    };
    const onError = vi.fn();
    const tracker = new Tracker({
      destinations: [broken, { name: 'ok', kind: 'db', handle: vi.fn(), consentChanged }],
      context: () => clientContext,
      onError,
    });
    tracker.applyConsent(GRANTED_CONSENT);
    expect(consentChanged).toHaveBeenCalledWith(GRANTED_CONSENT);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
