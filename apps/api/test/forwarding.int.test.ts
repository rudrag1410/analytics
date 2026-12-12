import { randomUUID } from 'node:crypto';
import {
  DEAD_LETTER_QUEUE,
  forwardJobOptions,
  FORWARD_QUEUES,
  QueueDestination,
  Tracker,
  type DeadLetterJob,
  type ForwardJob,
  type VendorKind,
} from '@habitloop/analytics';
import { DbDestination, Ga4MeasurementProtocolDestination } from '@habitloop/analytics/server';
import { createPrismaClient, type PrismaClient } from '@habitloop/db';
import { Queue } from 'bullmq';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { replayDeadLetters, startForwarders, type Forwarders } from '../src/jobs/forwarders';
import { PrismaAnalyticsEventWriter } from '../src/jobs/prisma-writer';
import { fakeVendor } from './fake-vendors';

const connection = { url: process.env.REDIS_URL ?? 'redis://localhost:6379' };
const ATTEMPTS = 3;
const WAIT = { timeout: 15_000, interval: 50 };

let db: PrismaClient;
let ga4: Awaited<ReturnType<typeof fakeVendor>>;
let prefix: string;
let queues: Record<VendorKind, Queue<ForwardJob>>;
let deadLetters: Queue<DeadLetterJob>;
let forwarders: Forwarders | null = null;
let userId: string;

const ga4Ok = () => ({ status: 204, body: '' });
const ga4Down = () => ({ status: 503, body: '' });

function start(only?: VendorKind[]) {
  const all = {
    ga4: new Ga4MeasurementProtocolDestination({
      measurementId: 'G-TEST',
      apiSecret: 'secret',
      endpoint: ga4.url,
      origin: 'https://habitloop.test',
    }),
    db: new DbDestination(new PrismaAnalyticsEventWriter(db)),
  };
  const destinations = only ? Object.fromEntries(only.map((k) => [k, all[k]])) : all;
  forwarders = startForwarders({
    connection,
    prefix,
    destinations,
    logger: { log: () => {}, warn: () => {}, error: () => {} },
  });
}

/** The API side, as in production: a server Tracker whose destinations enqueue. */
function apiTracker() {
  return new Tracker({
    destinations: (Object.keys(queues) as VendorKind[]).map(
      (k) => new QueueDestination(k, queues[k]),
    ),
    context: () => ({ source: 'server', platform: 'api', appVersion: 'test', env: 'local' }),
    strict: true,
  });
}

async function trackSignup(tracker = apiTracker(), consent = true) {
  const envelope = tracker.track(
    'signup_completed',
    { method: 'email' },
    {
      userId,
      anonymousId: randomUUID(),
      gaClientId: '111.222',
      consent: { analytics: consent, marketing: false },
    },
  )!;
  await tracker.flush();
  return envelope;
}

const rows = (eventId: string) => db.analyticsEvent.count({ where: { eventId } });

beforeAll(async () => {
  db = createPrismaClient(process.env.DATABASE_URL!);
  ga4 = await fakeVendor(ga4Ok);
});

afterAll(async () => {
  await ga4.close();
  await db.$disconnect();
});

beforeEach(async () => {
  prefix = `hl-test-${randomUUID()}`;
  const opts = {
    connection,
    prefix,
    defaultJobOptions: forwardJobOptions({ attempts: ATTEMPTS, backoffMs: 20 }),
  };
  queues = {
    ga4: new Queue(FORWARD_QUEUES.ga4, opts),
    db: new Queue(FORWARD_QUEUES.db, opts),
  };
  deadLetters = new Queue(DEAD_LETTER_QUEUE, { connection, prefix });
  ga4.requests.length = 0;
  ga4.respond = ga4Ok;
  userId = randomUUID();
  await db.user.create({ data: { id: userId, email: `${userId}@example.com` } });
});

afterEach(async () => {
  await forwarders?.close();
  forwarders = null;
  for (const q of [...Object.values(queues), deadLetters]) {
    await q.obliterate({ force: true });
    await q.close();
  }
  await db.analyticsEvent.deleteMany({ where: { userId } });
  await db.user.deleteMany({ where: { id: userId } });
});

describe('analytics forwarding', () => {
  it('a GA4 outage still delivers the DB copy; GA4 retries, dead-letters, then replays once', async () => {
    ga4.respond = ga4Down;
    start();
    const envelope = await trackSignup();

    await vi.waitFor(async () => {
      expect(await rows(envelope.event_id)).toBe(1);
      expect(await deadLetters.count()).toBe(1);
    }, WAIT);
    expect(ga4.requests).toHaveLength(ATTEMPTS);
    const [dead] = await deadLetters.getJobs(['waiting']);
    expect(dead!.data).toMatchObject({
      queue: FORWARD_QUEUES.ga4,
      jobId: envelope.event_id,
      attemptsMade: ATTEMPTS,
      data: { type: 'event', envelope: { event_id: envelope.event_id } },
    });
    expect(dead!.data.error).toContain('503');

    // GA4 is back: replaying delivers it once, and the DB copy is not written again.
    ga4.respond = ga4Ok;
    expect(await replayDeadLetters({ connection, prefix })).toBe(1);
    await vi.waitFor(() => expect(ga4.requests).toHaveLength(ATTEMPTS + 1), WAIT);
    const hit = JSON.parse(ga4.requests.at(-1)!.body) as {
      client_id: string;
      user_id: string;
      events: { name: string }[];
    };
    expect(ga4.requests.at(-1)!.path).toBe('/mp/collect?measurement_id=G-TEST&api_secret=secret');
    expect(hit).toMatchObject({
      client_id: '111.222',
      user_id: userId,
      events: [{ name: 'sign_up' }],
    });
    expect(await deadLetters.count()).toBe(0);
    expect(await rows(envelope.event_id)).toBe(1);
  });

  it('a permanent GA4 rejection (4xx) dead-letters at once, without retries', async () => {
    ga4.respond = () => ({ status: 400, body: '' });
    start();
    const envelope = await trackSignup();
    await vi.waitFor(async () => expect(await deadLetters.count()).toBe(1), WAIT);
    expect(ga4.requests).toHaveLength(1);
    expect(await rows(envelope.event_id)).toBe(1);
  });

  it('duplicate jobs produce one row: same job id, and a re-delivery after completion', async () => {
    start(['db']);
    const envelope = await trackSignup();
    // The same event enqueued again while the first job exists: BullMQ ignores the duplicate id.
    await queues.db.add('event', { type: 'event', envelope }, { jobId: envelope.event_id });
    await vi.waitFor(async () => expect(await queues.db.getCompletedCount()).toBe(1), WAIT);

    // Completed job removed (e.g. aged out) and the event delivered again: the DB ignores it.
    await queues.db.remove(envelope.event_id);
    await queues.db.add('event', { type: 'event', envelope }, { jobId: envelope.event_id });
    await vi.waitFor(async () => expect(await queues.db.getCompletedCount()).toBe(1), WAIT);
    expect(await rows(envelope.event_id)).toBe(1);
  });

  it('without analytics consent, a server event reaches only the DB', async () => {
    start();
    const envelope = await trackSignup(apiTracker(), false);
    await vi.waitFor(async () => expect(await rows(envelope.event_id)).toBe(1), WAIT);
    expect(await queues.ga4.count()).toBe(0);
    expect(ga4.requests).toHaveLength(0);
  });

  it('skips a destination that is not configured, without failing the job', async () => {
    start(['db']);
    const envelope = await trackSignup();
    await vi.waitFor(async () => expect(await queues.ga4.getCompletedCount()).toBe(1), WAIT);
    const [job] = await queues.ga4.getJobs(['completed']);
    expect(job!.returnvalue).toBe('skipped');
    await vi.waitFor(async () => expect(await rows(envelope.event_id)).toBe(1), WAIT);
    expect(await deadLetters.count()).toBe(0);
  });

  it('does not write events of a user deleted while they were queued', async () => {
    const envelope = await trackSignup(); // enqueued, no worker yet
    await db.user.delete({ where: { id: userId } });
    start(['db']);
    await vi.waitFor(async () => expect(await queues.db.getCompletedCount()).toBe(1), WAIT);
    expect(await rows(envelope.event_id)).toBe(0);
  });
});
