import { Injectable } from '@nestjs/common';
import type { CompleteOnboardingRequest } from '@habitloop/contracts';
import type { Goal, User } from '@habitloop/db';
import { Clock } from '../../common/clock';
import type { RequestAnalytics } from '../../common/request-context';
import { AnalyticsService } from '../analytics/analytics.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly clock: Clock,
  ) {}

  /** Idempotent: completing twice returns the user and emits nothing the second time. */
  async complete(
    user: User,
    input: CompleteOnboardingRequest,
    request: RequestAnalytics,
  ): Promise<User> {
    const now = this.clock.now();
    const { count } = await this.prisma.db.user.updateMany({
      where: { id: user.id, onboardedAt: null },
      data: {
        onboardedAt: now,
        goal: input.goal.toUpperCase() as Goal,
        ...(input.timezone && { timezone: input.timezone }),
      },
    });
    const updated = await this.prisma.db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (count === 0) return updated;

    const withReminder = await this.prisma.db.habit.count({
      where: { userId: user.id, archivedAt: null, reminderAt: { not: null } },
    });
    const actor = { user: updated, request };
    this.analytics.track(
      'onboarding_completed',
      {
        duration_total_ms: Math.max(0, now.getTime() - user.createdAt.getTime()),
        goal: input.goal,
        has_reminder: withReminder > 0,
      },
      actor,
    );
    this.analytics.identify(actor, { onboarding_completed: true });
    return updated;
  }
}
