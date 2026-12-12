import { HttpStatus, Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { DEAD_LETTER_QUEUE, FORWARD_QUEUES } from '@habitloop/analytics';
import type { AdminAnalyticsResponse, AdminEventsResponse } from '@habitloop/contracts';
import { reports, type User } from '@habitloop/db';
import { Queue } from 'bullmq';
import { ApiException } from '../../common/api-exception';
import { Clock } from '../../common/clock';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../prisma/prisma.service';

/** First-party analytics dashboard: reports from Postgres plus queue health. */
@Injectable()
export class AdminService implements OnModuleDestroy {
  private readonly logger = new Logger('Admin');
  private queues: Queue[] | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /** Admins are listed by email in ADMIN_EMAILS; everyone else gets 403. */
  assertAdmin(user: User): void {
    if (!this.env.ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      throw new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Admins only');
    }
  }

  async analytics(days: number): Promise<AdminAnalyticsResponse> {
    const db = this.prisma.db;
    const now = this.clock.now();
    const w = reports.windowOf(days, now);
    const [funnel, retention, volume, acquisition, reminders, reconciliation, top, pipeline] =
      await Promise.all([
        reports.funnel(db, w),
        reports.retention(db, w),
        reports.volume(db, w),
        reports.acquisition(db, w),
        reports.reminderClicks(db, w),
        reports.reconciliation(db, w),
        reports.topEvents(db, w),
        this.pipeline(),
      ]);
    return {
      days,
      generated_at: now.toISOString(),
      funnel,
      retention,
      volume,
      acquisition,
      reminders,
      reconciliation,
      pipeline,
      top_events: top,
    };
  }

  /** The newest stored events, for checking what reached `analytics_events`. */
  async events(name: string | undefined, limit: number): Promise<AdminEventsResponse> {
    const [rows, groups] = await Promise.all([
      this.prisma.db.analyticsEvent.findMany({
        where: { name },
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        take: limit,
      }),
      this.prisma.db.analyticsEvent.groupBy({ by: ['name'], _count: { _all: true } }),
    ]);
    return {
      count: rows.length,
      totals: groups
        .map((g) => ({ name: g.name, count: g._count._all }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      events: rows.map((row) => ({
        event_id: row.eventId,
        name: row.name,
        source: row.source,
        user_id: row.userId,
        anonymous_id: row.anonymousId,
        session_id: row.sessionId,
        properties: row.properties,
        occurred_at: row.occurredAt.toISOString(),
        received_at: row.receivedAt.toISOString(),
      })),
    };
  }

  private async pipeline(): Promise<AdminAnalyticsResponse['pipeline']> {
    if (!this.env.ANALYTICS_ENABLED) return null;
    this.queues ??= [...Object.values(FORWARD_QUEUES), DEAD_LETTER_QUEUE].map(
      (name) =>
        new Queue(name, {
          connection: { url: this.env.REDIS_URL, maxRetriesPerRequest: 1, connectTimeout: 2000 },
          prefix: this.env.ANALYTICS_QUEUE_PREFIX,
        }),
    );
    try {
      const counts = await Promise.race([
        Promise.all(this.queues.map((q) => q.getJobCounts('waiting', 'delayed', 'failed'))),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
      ]);
      return this.queues.map((q, i) => ({
        queue: q.name,
        waiting: (counts[i]!.waiting ?? 0) + (counts[i]!.delayed ?? 0),
        failed: q.name === DEAD_LETTER_QUEUE ? (counts[i]!.waiting ?? 0) : (counts[i]!.failed ?? 0),
      }));
    } catch (error) {
      this.logger.warn(`Queue health unavailable: ${String(error)}`);
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all((this.queues ?? []).map((q) => q.close().catch(() => undefined)));
  }
}
