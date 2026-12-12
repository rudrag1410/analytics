import { HttpStatus, Injectable } from '@nestjs/common';
import type { UpgradeTrigger } from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { ApiException } from '../../common/api-exception';
import { Clock } from '../../common/clock';
import type { RequestAnalytics } from '../../common/request-context';
import { AnalyticsService } from '../analytics/analytics.service';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 3600 * 1000;

/**
 * Plan changes. There is no payment gateway: Pro is a free, instant upgrade, so the
 * upgrade funnel and Pro gates stay measurable without billing.
 */
@Injectable()
export class PlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly clock: Clock,
  ) {}

  async upgrade(user: User, trigger: UpgradeTrigger, request: RequestAnalytics): Promise<User> {
    const now = this.clock.now();
    // Conditional update: two concurrent upgrades change the plan (and track) only once.
    const { count } = await this.prisma.db.user.updateMany({
      where: { id: user.id, plan: 'FREE' },
      data: { plan: 'PRO', planChangedAt: now },
    });
    const updated = await this.prisma.db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (count === 1) {
      const actor = { user: updated, request };
      this.analytics.track(
        'plan_upgraded',
        {
          from_plan: 'free',
          to_plan: 'pro',
          trigger,
          days_since_signup: Math.floor((now.getTime() - user.createdAt.getTime()) / DAY_MS),
        },
        actor,
      );
      this.analytics.identify(actor, { plan: 'pro' });
    }
    return updated;
  }

  async downgrade(user: User, request: RequestAnalytics): Promise<User> {
    const now = this.clock.now();
    const { count } = await this.prisma.db.user.updateMany({
      where: { id: user.id, plan: 'PRO' },
      data: { plan: 'FREE', planChangedAt: now },
    });
    const updated = await this.prisma.db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (count === 1) {
      const since = user.planChangedAt ?? user.createdAt;
      const actor = { user: updated, request };
      this.analytics.track(
        'plan_downgraded',
        {
          from_plan: 'pro',
          to_plan: 'free',
          tenure_days: Math.floor((now.getTime() - since.getTime()) / DAY_MS),
        },
        actor,
      );
      this.analytics.identify(actor, { plan: 'free' });
    }
    return updated;
  }
}

/** Throws PLAN_REQUIRED (403) unless the user is on Pro. */
export function requirePro(user: Pick<User, 'plan'>, feature: string): void {
  if (user.plan !== 'PRO') {
    throw new ApiException(HttpStatus.FORBIDDEN, 'PLAN_REQUIRED', `${feature} is a Pro feature`, {
      plan: 'pro',
    });
  }
}
