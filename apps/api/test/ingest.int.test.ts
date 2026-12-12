import { randomUUID } from 'node:crypto';
import { CONSENT_COOKIE, serializeConsent } from '@habitloop/analytics';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, START, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

const ANON = randomUUID();
const consentCookie = (analytics: boolean) =>
  `${CONSENT_COOKIE}=${serializeConsent({ analytics, marketing: false })}`;

function clientEvent(name: string, properties: Record<string, unknown>, extra: object = {}) {
  return {
    event_id: randomUUID(),
    event_name: name,
    timestamp: START,
    properties,
    anonymous_id: ANON,
    session_id: 's-1',
    ga_client_id: '123.456',
    app_version: '1.2.3',
    ...extra,
  };
}
const cta = (extra: object = {}) =>
  clientEvent(
    'cta_clicked',
    { cta_id: 'hero_start_free', location: 'hero', label: 'Start' },
    extra,
  );

describe('POST /v1/analytics/events', () => {
  it('accepts consented client events into the DB copy only, never to vendors', async () => {
    const event = cta();
    const res = await t
      .client()
      .post('/v1/analytics/events')
      .set('Cookie', consentCookie(true))
      .send({ events: [event] })
      .expect(202);
    expect(res.body).toEqual({ accepted: 1, rejected: [] });
    expect(t.dest.db.events).toHaveLength(1);
    expect(t.dest.db.events[0]).toMatchObject({
      event_id: event.event_id,
      event_name: 'cta_clicked',
      source: 'client',
      platform: 'web',
      app_version: '1.2.3',
      anonymous_id: ANON,
      user_id: null,
      timestamp: START,
    });
    expect(t.dest.ga4.events).toHaveLength(0);
  });

  it('takes user_id and plan from the session, never from the payload', async () => {
    const { agent, user } = await signedInClient(t);
    t.dest.db.clear();
    const forged = cta({ user_id: randomUUID(), plan: 'pro', source: 'server' });
    await agent
      .post('/v1/analytics/events')
      .set('Cookie', consentCookie(true))
      .send({ events: [forged] })
      .expect(202);
    expect(t.dest.db.events[0]).toMatchObject({ user_id: user.id, plan: 'free', source: 'client' });
  });

  it('rejects per event: no consent, unknown, server-only, invalid properties', async () => {
    const res = await t
      .client()
      .post('/v1/analytics/events')
      .send({
        events: [
          cta(), // no consent cookie
          clientEvent('consent_updated', {
            analytics: false,
            marketing: false,
            action: 'reject_all',
          }),
        ],
      })
      .expect(202);
    expect(res.body).toEqual({ accepted: 1, rejected: [{ index: 0, code: 'no_consent' }] });
    expect(t.dest.db.events.map((e) => e.event_name)).toEqual(['consent_updated']);

    const mixed = await t
      .client()
      .post('/v1/analytics/events')
      .set('Cookie', consentCookie(true))
      .send({
        events: [
          clientEvent('made_up_event', {}),
          clientEvent('signup_completed', { method: 'email' }),
          clientEvent('cta_clicked', { cta_id: 'x', location: 'nowhere', label: 'x' }),
          cta(),
        ],
      })
      .expect(202);
    expect(mixed.body).toEqual({
      accepted: 1,
      rejected: [
        { index: 0, code: 'unknown_event' },
        { index: 1, code: 'source_mismatch' },
        { index: 2, code: 'invalid_properties' },
      ],
    });
  });

  it('replaces implausible client timestamps with the receive time', async () => {
    await t
      .client()
      .post('/v1/analytics/events')
      .set('Cookie', consentCookie(true))
      .send({
        events: [
          cta({ timestamp: '2020-01-01T00:00:00.000Z' }),
          cta({ timestamp: '2030-01-01T00:00:00.000Z' }),
          cta({ timestamp: '2026-12-11T11:59:00.000Z' }),
        ],
      })
      .expect(202);
    expect(t.dest.db.events.map((e) => e.timestamp)).toEqual([
      START,
      START,
      '2026-12-11T11:59:00.000Z',
    ]);
  });

  it('validates the batch: shape and at most 50 events', async () => {
    const agent = t.client();
    await agent.post('/v1/analytics/events').send({ events: [] }).expect(400);
    await agent
      .post('/v1/analytics/events')
      .send({ events: Array.from({ length: 51 }, () => cta()) })
      .expect(400);
    await agent
      .post('/v1/analytics/events')
      .send({ events: [{ ...cta(), event_id: 'not-a-uuid' }] })
      .expect(400);
  });
});
