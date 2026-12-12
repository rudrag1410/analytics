import {
  DEAD_LETTER_QUEUE,
  FORWARD_QUEUES,
  PermanentDeliveryError,
  type DeadLetterJob,
  type Destination,
  type ForwardJob,
  type VendorKind,
} from '@habitloop/analytics';
import { Queue, UnrecoverableError, Worker, type ConnectionOptions, type Job } from 'bullmq';

export type ForwardResult = 'delivered' | 'skipped';
export type DestinationsByKind = Partial<Record<VendorKind, Destination | null>>;

interface Logger {
  log(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

/**
 * Deliver one job to one destination. A destination that is not configured (no credentials in
 * this environment) completes the job as `skipped`, so queues never back up because of it.
 * Permanent failures (bad payload, missing identity) are not retried.
 */
export async function processForwardJob(
  data: ForwardJob,
  destination: Destination | null | undefined,
): Promise<ForwardResult> {
  if (!destination) return 'skipped';
  try {
    await destination.handle(data.envelope);
    return 'delivered';
  } catch (error) {
    if (error instanceof PermanentDeliveryError) throw new UnrecoverableError(error.message);
    throw error;
  }
}

/** True when BullMQ will not retry this job again. */
export function isFinalFailure(job: Job, error: Error): boolean {
  return error instanceof UnrecoverableError || job.attemptsMade >= (job.opts.attempts ?? 1);
}

export interface ForwardersOptions {
  connection: ConnectionOptions;
  prefix: string;
  destinations: DestinationsByKind;
  concurrency?: number;
  logger?: Logger;
}

export interface Forwarders {
  workers: Worker<ForwardJob, ForwardResult>[];
  deadLetters: Queue<DeadLetterJob>;
  close(): Promise<void>;
}

/**
 * One BullMQ worker per destination queue (docs/ANALYTICS.md §4): each destination retries on its own, with
 * the attempts and exponential backoff the producer set. A job that fails for good is copied to
 * the dead-letter queue with its last error, for inspection and `replay-dead-letters`.
 */
export function startForwarders(options: ForwardersOptions): Forwarders {
  const { connection, prefix, destinations, logger = console } = options;
  const deadLetters = new Queue<DeadLetterJob>(DEAD_LETTER_QUEUE, { connection, prefix });

  const workers = (Object.keys(FORWARD_QUEUES) as VendorKind[]).map((kind) => {
    const queue = FORWARD_QUEUES[kind];
    const destination = destinations[kind] ?? null;
    if (!destination) logger.log(`${queue}: destination not configured, jobs will be skipped`);

    const worker = new Worker<ForwardJob, ForwardResult>(
      queue,
      (job) => processForwardJob(job.data, destination),
      {
        connection: { ...connection, maxRetriesPerRequest: null },
        prefix,
        concurrency: options.concurrency ?? 10,
      },
    );

    worker.on('failed', (job, error) => {
      if (!job) return;
      const final = isFinalFailure(job, error);
      const label = `${queue} job ${job.id} (${job.data.type}) attempt ${job.attemptsMade}`;
      if (!final) {
        logger.warn(`${label} failed, will retry: ${error.message}`);
        return;
      }
      logger.error(`${label} failed for good, dead-lettered: ${error.message}`);
      const dead: DeadLetterJob = {
        queue,
        jobId: String(job.id),
        data: job.data,
        error: error.message,
        attemptsMade: job.attemptsMade,
        failedAt: new Date().toISOString(),
      };
      deadLetters
        .add('dead', dead, { jobId: `${queue}-${job.id}`, removeOnComplete: true })
        .catch((e: unknown) => logger.error(`could not dead-letter ${label}: ${String(e)}`));
    });
    worker.on('error', (error) => logger.error(`${queue} worker error: ${error.message}`));
    return worker;
  });

  return {
    workers,
    deadLetters,
    async close() {
      await Promise.all(workers.map((w) => w.close()));
      await deadLetters.close();
    },
  };
}

/**
 * Put dead-lettered jobs back on their queue (after fixing credentials, say). The failed original
 * is removed first so its job id (the event_id) is free again: the event is still enqueued once.
 */
export async function replayDeadLetters(options: {
  connection: ConnectionOptions;
  prefix: string;
  limit?: number;
}): Promise<number> {
  const { connection, prefix } = options;
  const deadLetters = new Queue<DeadLetterJob>(DEAD_LETTER_QUEUE, { connection, prefix });
  const queues = new Map<string, Queue<ForwardJob>>();
  let replayed = 0;
  try {
    const jobs = await deadLetters.getJobs(['waiting', 'delayed'], 0, (options.limit ?? 1000) - 1);
    for (const dead of jobs) {
      const { queue: name, jobId, data } = dead.data;
      let queue = queues.get(name);
      if (!queue) {
        queue = new Queue<ForwardJob>(name, { connection, prefix });
        queues.set(name, queue);
      }
      await queue.remove(jobId);
      await queue.add(data.type, data, {
        jobId,
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
      });
      await dead.remove();
      replayed += 1;
    }
  } finally {
    await Promise.all([...queues.values()].map((q) => q.close()));
    await deadLetters.close();
  }
  return replayed;
}
