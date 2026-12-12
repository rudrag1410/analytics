import type { Destination, Envelope, VendorKind } from './types';

/**
 * The forwarding queues shared by the API (producer) and its background jobs (consumers). docs/ANALYTICS.md §4.
 *
 * One queue per destination, so destinations retry and fail independently: a GA4 outage never
 * delays the DB copy, and a DB retry never re-sends to GA4 (whose Measurement Protocol has no dedupe).
 * Each event job's id is the event_id, so the same event is only enqueued once per destination.
 */
export const FORWARD_QUEUES = {
  ga4: 'analytics-ga4',
  db: 'analytics-db',
} as const satisfies Record<VendorKind, string>;
export type ForwardQueueName = (typeof FORWARD_QUEUES)[VendorKind];

/** Jobs that exhausted their retries (or failed permanently), kept for inspection and replay. */
export const DEAD_LETTER_QUEUE = 'analytics-dead-letter';

export interface ForwardJob {
  type: 'event';
  envelope: Envelope;
}

export interface DeadLetterJob {
  queue: ForwardQueueName;
  jobId: string;
  data: ForwardJob;
  error: string;
  attemptsMade: number;
  failedAt: string;
}

export const FORWARD_ATTEMPTS = 5;
export const FORWARD_BACKOFF_MS = 2000;

/** BullMQ default job options for the forwarding queues (structurally typed: no bullmq import). */
export function forwardJobOptions(overrides: { attempts?: number; backoffMs?: number } = {}) {
  return {
    attempts: overrides.attempts ?? FORWARD_ATTEMPTS,
    backoff: { type: 'exponential' as const, delay: overrides.backoffMs ?? FORWARD_BACKOFF_MS },
    // Completed ids are kept a day, so a duplicate enqueue in that window is a no-op.
    removeOnComplete: { age: 24 * 3600, count: 50_000 },
    // Failed jobs are copied to the dead-letter queue; keep the originals a week for debugging.
    removeOnFail: { age: 7 * 24 * 3600 },
  };
}

/** The part of a BullMQ Queue the producer needs. */
export interface QueueLike {
  add(name: string, data: ForwardJob, opts?: { jobId?: string }): Promise<unknown>;
  close(): Promise<void>;
}

/**
 * Producer side: a Destination that enqueues instead of delivering. The Tracker's routing and
 * consent rules decide which of the three queues an event reaches, before anything is enqueued.
 */
export class QueueDestination implements Destination {
  readonly name: string;

  constructor(
    readonly kind: VendorKind,
    private readonly queue: QueueLike,
  ) {
    this.name = `queue:${FORWARD_QUEUES[kind]}`;
  }

  async handle(envelope: Envelope): Promise<void> {
    await this.queue.add('event', { type: 'event', envelope }, { jobId: envelope.event_id });
  }

  close(): Promise<void> {
    return this.queue.close();
  }
}

/** A delivery that will never succeed (bad payload, missing identity): do not retry it. */
export class PermanentDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermanentDeliveryError';
  }
}
