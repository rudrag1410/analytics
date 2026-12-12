import { describe, expect, it, vi } from 'vitest';
import { DENIED_CONSENT, GRANTED_CONSENT, type ConsentState } from './consent';
import { InMemoryDestination } from './destinations/memory';
import { AnalyticsError } from './errors';
import { Tracker, type TrackerOptions } from './track';
import { clientContext, HABIT_ID, serverContext, USER_ID, validProps } from './testing/fixtures';
import type { Destination, TrackContext } from './types';

function setup(
  opts: Partial<TrackerOptions> & { ctx?: TrackContext; consent?: () => ConsentState } = {},
) {
  const ga4 = new InMemoryDestination('ga4');
  const db = new InMemoryDestination('db');
  const debug = new InMemoryDestination('debug');
  const onError = vi.fn();
  const tracker = new Tracker({
    destinations: [ga4, db, debug],
    context: () => opts.ctx ?? clientContext,
    consent: opts.consent ?? (() => GRANTED_CONSENT),
    onError,
    ...opts,
  });
  return { tracker, ga4, db, debug, onError };
}

describe('Tracker.track', () => {
  it('builds the standard envelope', () => {
    const { tracker, ga4 } = setup();
    const env = tracker.track('cta_clicked', validProps.cta_clicked);
    expect(env).toMatchObject({
      event_name: 'cta_clicked',
      anonymous_id: clientContext.anonymousId,
      session_id: 's-1',
      source: 'client',
      platform: 'web',
      env: 'local',
      user_id: null,
      plan: null,
      properties: validProps.cta_clicked,
    });
    expect(env!.event_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(env!.timestamp).toString()).not.toBe('Invalid Date');
    expect(ga4.events).toEqual([env]);
  });

  it('fans out to every destination the plan lists', () => {
    const { tracker, ga4, db, debug } = setup();
    tracker.track('session_started', validProps.session_started);
    expect(ga4.events).toHaveLength(0); // GA4 records session_start itself
    expect(db.events).toHaveLength(1);
    expect(debug.events).toHaveLength(1);
  });

  it('sends nothing to vendors without consent', () => {
    const { tracker, ga4, db, debug } = setup({ consent: () => DENIED_CONSENT });
    tracker.track('page_viewed', validProps.page_viewed);
    tracker.track('consent_updated', validProps.consent_updated);
    expect(ga4.events).toHaveLength(0);
    expect(db.eventNames).toEqual(['consent_updated']);
    expect(debug.eventNames).toEqual(['page_viewed', 'consent_updated']);
  });

  it('defaults to denied consent when no consent source is given', () => {
    const ga4 = new InMemoryDestination('ga4');
    const tracker = new Tracker({ destinations: [ga4], context: () => clientContext });
    tracker.track('page_viewed', validProps.page_viewed);
    expect(ga4.events).toHaveLength(0);
  });

  it('uses per-call consent on the server (User.analyticsConsent)', () => {
    const { tracker, ga4, db } = setup({ ctx: serverContext, consent: () => DENIED_CONSENT });
    tracker.track('habit_created', validProps.habit_created, { userId: USER_ID });
    tracker.track('habit_created', validProps.habit_created, {
      userId: USER_ID,
      consent: GRANTED_CONSENT,
    });
    expect(ga4.events).toHaveLength(1);
    expect(db.events).toHaveLength(2);
  });

  it('applies overrides: user, event id and timestamp', () => {
    const { tracker } = setup({ ctx: serverContext });
    const eventId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const env = tracker.track('plan_upgraded', validProps.plan_upgraded, {
      userId: USER_ID,
      plan: 'pro',
      eventId,
      timestamp: '2026-12-01T10:00:00Z',
    });
    expect(env).toMatchObject({
      user_id: USER_ID,
      plan: 'pro',
      event_id: eventId,
      timestamp: '2026-12-01T10:00:00.000Z',
    });
  });

  it('sanitizes properties after validation', () => {
    const { tracker, ga4 } = setup();
    tracker.track('page_viewed', {
      path: `/habits/${HABIT_ID}?invite=me@example.com`,
      referrer: 'https://mail.example.com/inbox?u=me@example.com',
    });
    expect(ga4.events[0]!.properties).toEqual({
      path: '/habits/:id',
      referrer: 'https://mail.example.com/inbox',
    });
  });

  it('drops unknown keys and reports them', () => {
    const { tracker, ga4, onError } = setup();
    // @ts-expect-error: email is not an allowed property
    tracker.track('signup_started', { method: 'email', email: 'jane@example.com' });
    expect(ga4.events[0]!.properties).toEqual({ method: 'email' });
    expect(onError).toHaveBeenCalledOnce();
  });

  describe('invalid calls', () => {
    const cases: [string, (t: Tracker) => unknown, string][] = [
      // @ts-expect-error: unknown event
      ['unknown event', (t) => t.track('made_up', {}), 'unknown_event'],
      // @ts-expect-error: wrong enum
      ['bad props', (t) => t.track('signup_started', { method: 'sms' }), 'invalid_properties'],
      [
        'server event from the client',
        (t) => t.track('plan_upgraded', validProps.plan_upgraded),
        'source_mismatch',
      ],
      [
        'email as user id',
        (t) => t.track('cta_clicked', validProps.cta_clicked, { userId: 'jane@example.com' }),
        'invalid_user_id',
      ],
      [
        'non-uuid event id',
        (t) => t.track('cta_clicked', validProps.cta_clicked, { eventId: 'evt_123' }),
        'invalid_event_id',
      ],
    ];

    it.each(cases)('%s: returns null and reports in lenient mode', (_, call, code) => {
      const { tracker, ga4, onError } = setup();
      expect(call(tracker)).toBeNull();
      expect(ga4.events).toHaveLength(0);
      expect(onError.mock.calls[0]![0]).toMatchObject({ code });
    });

    it.each(cases)('%s: throws in strict mode', (_, call, code) => {
      const { tracker } = setup({ strict: true });
      expect(() => call(tracker)).toThrow(AnalyticsError);
      try {
        call(tracker);
      } catch (e) {
        expect((e as AnalyticsError).code).toBe(code);
      }
    });
  });

  it('delivers nothing and returns null when disabled', () => {
    const { tracker, debug } = setup({ enabled: false });
    expect(tracker.track('cta_clicked', validProps.cta_clicked)).toBeNull();
    expect(debug.events).toHaveLength(0);
  });

  it('isolates destination failures (sync and async) from each other and the caller', async () => {
    const throwing: Destination = {
      name: 'throws',
      kind: 'ga4',
      handle: () => {
        throw new Error('boom');
      },
    };
    const rejecting: Destination = {
      name: 'rejects',
      kind: 'ga4',
      handle: () => Promise.reject(new Error('down')),
    };
    const db = new InMemoryDestination('db');
    const onError = vi.fn();
    const tracker = new Tracker({
      destinations: [throwing, rejecting, db],
      context: () => clientContext,
      consent: () => GRANTED_CONSENT,
      strict: true, // even strict mode never throws destination errors
      onError,
    });

    expect(() => tracker.track('cta_clicked', validProps.cta_clicked)).not.toThrow();
    await tracker.flush();
    expect(db.events).toHaveLength(1);
    expect(onError.mock.calls.map(([, info]) => info.destination).sort()).toEqual([
      'rejects',
      'throws',
    ]);
  });

  it('flush waits for async destinations', async () => {
    let done = false;
    const slow: Destination = {
      name: 'slow',
      kind: 'db',
      handle: () => new Promise<void>((r) => setTimeout(() => ((done = true), r()), 10)),
    };
    const tracker = new Tracker({
      destinations: [slow],
      context: () => clientContext,
      consent: () => GRANTED_CONSENT,
    });
    tracker.track('cta_clicked', validProps.cta_clicked);
    expect(done).toBe(false);
    await tracker.flush();
    expect(done).toBe(true);
  });
});

describe('Tracker.prepare', () => {
  it('validates without delivering', () => {
    const { tracker, debug } = setup();
    const env = tracker.prepare('cta_clicked', validProps.cta_clicked);
    expect(env.event_name).toBe('cta_clicked');
    expect(debug.events).toHaveLength(0);
  });
});

describe('Tracker.identify and reset', () => {
  it('identifies with the internal id and valid traits, gated by consent', () => {
    const { tracker, ga4, debug } = setup({ consent: () => DENIED_CONSENT });
    tracker.identify(USER_ID, { plan: 'free', signup_date: '2026-12-11' });
    expect(ga4.records).toHaveLength(0);
    expect(debug.records).toEqual([
      { type: 'identify', userId: USER_ID, traits: { plan: 'free', signup_date: '2026-12-11' } },
    ]);
  });

  it('strips non-allow-listed traits such as email', () => {
    const { tracker, ga4 } = setup();
    // @ts-expect-error: email is not a user property
    tracker.identify(USER_ID, { plan: 'pro', email: 'jane@example.com' });
    expect(ga4.records[0]).toEqual({
      type: 'identify',
      userId: USER_ID,
      traits: { plan: 'pro' },
    });
  });

  it('refuses an email as the identity', () => {
    const { tracker, ga4, onError } = setup();
    tracker.identify('jane@example.com');
    expect(ga4.records).toHaveLength(0);
    expect(onError.mock.calls[0]![0]).toMatchObject({ code: 'invalid_user_id' });
  });

  it('reset reaches every destination', () => {
    const { tracker, ga4, db } = setup();
    tracker.reset();
    expect(ga4.records).toEqual([{ type: 'reset' }]);
    expect(db.records).toEqual([{ type: 'reset' }]);
  });
});
