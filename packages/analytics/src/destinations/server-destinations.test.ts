import { describe, expect, it, vi } from 'vitest';
import { buildEnvelope } from '../envelope';
import { PermanentDeliveryError, QueueDestination, type ForwardJob } from '../queue';
import { clientContext, serverContext, USER_ID } from '../testing/fixtures';
import { toAnalyticsEventRow } from './db.server';
import { FirstPartyDestination } from './first-party.client';
import { Ga4MeasurementProtocolDestination, pseudoClientId, toGa4MpPayload } from './ga4.server';

const EVENT_ID = '7d2f7c1e-0a0e-4c3a-9a43-1f1f6f0c1a11';
const signup = buildEnvelope(
  'signup_completed',
  { method: 'email', first_touch_source: 'newsletter' },
  {
    ...serverContext,
    userId: USER_ID,
    anonymousId: 'f1d3c5a0-6a8e-4c3a-9a43-1f1f6f0c1a22',
    gaClientId: '123.456',
    gaSessionId: '1700000000',
    plan: 'free',
  },
  { eventId: EVENT_ID, timestamp: '2026-12-11T10:00:00.000Z' },
);

describe('GA4 Measurement Protocol payload', () => {
  it('maps names, ids, session and timestamp', () => {
    expect(toGa4MpPayload(signup)).toEqual({
      client_id: '123.456',
      user_id: USER_ID,
      timestamp_micros: Date.parse('2026-12-11T10:00:00.000Z') * 1000,
      non_personalized_ads: true,
      events: [
        {
          name: 'sign_up',
          params: {
            session_id: '1700000000',
            engagement_time_msec: 1,
            method: 'email',
            first_touch_source: 'newsletter',
          },
        },
      ],
    });
  });

  it('derives a stable pseudo client_id when the browser gave none', () => {
    const noGa = { ...signup, ga_client_id: null, ga_session_id: null };
    const id = toGa4MpPayload(noGa).client_id;
    expect(id).toMatch(/^\d+\.\d+$/);
    expect(id).toBe(pseudoClientId(USER_ID));
    expect(pseudoClientId('11111111-1111-4111-8111-111111111111')).not.toBe(id);
  });

  it('fails permanently with neither client_id nor user_id', () => {
    expect(() => toGa4MpPayload({ ...signup, ga_client_id: null, user_id: null })).toThrow(
      PermanentDeliveryError,
    );
  });
});

describe('Ga4MeasurementProtocolDestination', () => {
  const make = (responses: Response[], validate = false) => {
    const fetch = vi.fn(async () => responses.shift() ?? new Response(null, { status: 204 }));
    const d = new Ga4MeasurementProtocolDestination({
      measurementId: 'G-TEST',
      apiSecret: 's3cret',
      endpoint: 'https://ga.test',
      validate,
      fetch: fetch as unknown as typeof globalThis.fetch,
    });
    return { d, fetch };
  };

  it('posts to /mp/collect with measurement id and secret', async () => {
    const { d, fetch } = make([new Response(null, { status: 204 })]);
    await d.handle(signup);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://ga.test/mp/collect?measurement_id=G-TEST&api_secret=s3cret');
    expect(JSON.parse(String(init.body)).events[0].name).toBe('sign_up');
  });

  it('retries 5xx and 429, fails permanently on other 4xx', async () => {
    await expect(
      make([new Response(null, { status: 503 })]).d.handle(signup),
    ).rejects.not.toBeInstanceOf(PermanentDeliveryError);
    await expect(make([new Response(null, { status: 429 })]).d.handle(signup)).rejects.toThrow(
      '429',
    );
    await expect(
      make([new Response(null, { status: 400 })]).d.handle(signup),
    ).rejects.toBeInstanceOf(PermanentDeliveryError);
  });

  it('validate mode fails permanently on validation messages and does not collect', async () => {
    const { d, fetch } = make(
      [Response.json({ validationMessages: [{ description: 'bad param' }] })],
      true,
    );
    await expect(d.handle(signup)).rejects.toThrow('bad param');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

it('toAnalyticsEventRow keeps the envelope context', () => {
  expect(toAnalyticsEventRow(signup)).toEqual({
    eventId: EVENT_ID,
    name: 'signup_completed',
    userId: USER_ID,
    anonymousId: signup.anonymous_id,
    sessionId: null,
    source: 'server',
    occurredAt: new Date('2026-12-11T10:00:00.000Z'),
    properties: { method: 'email', first_touch_source: 'newsletter' },
    context: {
      platform: 'api',
      app_version: serverContext.appVersion,
      env: serverContext.env,
      plan: 'free',
      ga_client_id: '123.456',
      ga_session_id: '1700000000',
    },
  });
});

describe('QueueDestination', () => {
  const queue = () => ({ add: vi.fn(async () => undefined), close: vi.fn(async () => undefined) });

  it('enqueues events with jobId = event_id', async () => {
    const q = queue();
    await new QueueDestination('ga4', q).handle(signup);
    expect(q.add).toHaveBeenCalledWith(
      'event',
      { type: 'event', envelope: signup } satisfies ForwardJob,
      {
        jobId: EVENT_ID,
      },
    );
  });
});

describe('FirstPartyDestination', () => {
  const envelope = (i: number) =>
    buildEnvelope('cta_clicked', { cta_id: `c${i}`, location: 'hero', label: 'x' }, clientContext);

  function setup(status = 202) {
    vi.useFakeTimers();
    let hide: () => void = () => {};
    const fetch = vi.fn(async () => new Response(null, { status }));
    const sendBeacon = vi.fn((_url: string, _data: Blob) => true);
    const d = new FirstPartyDestination({
      endpoint: '/v1/analytics/events',
      batchSize: 3,
      flushIntervalMs: 2000,
      fetch: fetch as unknown as typeof globalThis.fetch,
      sendBeacon,
      onPageHide: (f) => (hide = f),
    });
    const sent = () =>
      fetch.mock.calls.map(
        (c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)).events.length,
      );
    return { d, fetch, sendBeacon, sent, hide: () => hide() };
  }

  it('batches by size and by interval', async () => {
    const { d, sent } = setup();
    for (let i = 0; i < 4; i++) d.handle(envelope(i));
    await vi.advanceTimersByTimeAsync(0);
    expect(sent()).toEqual([3]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(sent()).toEqual([3, 1]);
    vi.useRealTimers();
  });

  it('keeps events for retry on 5xx / network errors, drops them on 4xx', async () => {
    const failing = setup(503);
    failing.d.handle(envelope(1));
    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(failing.sent()).toEqual([1, 1]);
    vi.useRealTimers();

    const rejected = setup(400);
    rejected.d.handle(envelope(1));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(rejected.sent()).toEqual([1]);
    vi.useRealTimers();
  });

  it('flushes the queue with sendBeacon when the page is hidden', () => {
    const { d, sendBeacon, hide } = setup();
    d.handle(envelope(1));
    d.handle(envelope(2));
    hide();
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(sendBeacon.mock.calls[0]![0]).toBe('/v1/analytics/events');
    vi.useRealTimers();
  });
});
