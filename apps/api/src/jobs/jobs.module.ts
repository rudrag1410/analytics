import {
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationBootstrap,
  type BeforeApplicationShutdown,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../modules/prisma/prisma.service';
import { destinationsFromEnv } from './destinations';
import { startForwarders, type Forwarders } from './forwarders';
import { smtpMailer } from './mailer';
import { runReminderTick } from './reminder-tick';

export const REMINDERS_QUEUE = 'reminders';
const TICK_MS = 5 * 60 * 1000;

/**
 * Background jobs, in the API process (docs/ANALYTICS.md §4):
 * - one BullMQ consumer per analytics destination queue (GA4, our database);
 * - the reminder-email tick.
 * BullMQ coordinates through Redis, so several API replicas can all run this safely.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger('Jobs');
  private forwarders: Forwarders | null = null;
  private reminderQueue: Queue | null = null;
  private reminderWorker: Worker | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.env.JOBS_ENABLED) {
      this.logger.warn('JOBS_ENABLED=false: no analytics forwarding or reminder emails here');
      return;
    }
    await this.startReminders();
    if (!this.env.ANALYTICS_ENABLED) {
      this.logger.warn('ANALYTICS_ENABLED=false: not consuming the analytics queues');
      return;
    }
    this.forwarders = startForwarders({
      connection: { url: this.env.REDIS_URL },
      prefix: this.env.ANALYTICS_QUEUE_PREFIX,
      destinations: destinationsFromEnv(this.env, this.prisma.db),
      concurrency: this.env.FORWARD_CONCURRENCY,
      logger: this.logger,
    });
    this.logger.log('Consuming analytics-ga4, analytics-db');
  }

  /**
   * Reminder emails: a BullMQ job scheduler fires a tick every 5 minutes. With several replicas
   * only one processes each tick; the reminder log makes a duplicate tick harmless.
   */
  private async startReminders(): Promise<void> {
    if (!this.env.REMINDERS_ENABLED) {
      this.logger.warn('REMINDERS_ENABLED=false: no reminder emails');
      return;
    }
    const connection = { url: this.env.REDIS_URL };
    const prefix = this.env.ANALYTICS_QUEUE_PREFIX;
    const mailer = smtpMailer(this.env.SMTP_URL, this.env.MAIL_FROM);
    this.reminderQueue = new Queue(REMINDERS_QUEUE, { connection, prefix });
    await this.reminderQueue.upsertJobScheduler(
      'reminder-tick',
      { every: TICK_MS },
      { name: 'tick', opts: { removeOnComplete: 100, removeOnFail: 100 } },
    );
    this.reminderWorker = new Worker(
      REMINDERS_QUEUE,
      async () => {
        const result = await runReminderTick(new Date(), {
          db: this.prisma.db,
          mailer,
          webOrigin: this.env.WEB_ORIGIN,
          linkSecret: this.env.REMINDER_LINK_SECRET,
        });
        if (result.sent || result.failed) {
          this.logger.log(`Reminders: ${result.sent} sent, ${result.failed} failed`);
        }
        return result;
      },
      { connection: { ...connection, maxRetriesPerRequest: null }, prefix, concurrency: 1 },
    );
    this.reminderWorker.on('failed', (_job, error) =>
      this.logger.error(`Reminder tick failed: ${error.message}`),
    );
    this.logger.log('Reminder emails scheduled every 5 minutes');
  }

  /** Finish in-flight jobs (BullMQ waits for them) before Prisma disconnects. */
  async beforeApplicationShutdown(): Promise<void> {
    await this.forwarders?.close();
    await this.reminderWorker?.close();
    await this.reminderQueue?.close();
  }
}

@Module({ providers: [JobsService] })
export class JobsModule {}
