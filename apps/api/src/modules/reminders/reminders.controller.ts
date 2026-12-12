import { Controller, Get, Inject, Param, Res } from '@nestjs/common';
import { verifyReminderLink } from '@habitloop/analytics/server';
import type { Response } from 'express';
import { Clock } from '../../common/clock';
import { ENV, type Env } from '../../config/env';
import { AnalyticsService } from '../analytics/analytics.service';
import { Public } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Tracked links in reminder emails: `/v1/r/:token` records `reminder_email_clicked` server-side
 * (email clients block scripts and many users never accepted cookies) and redirects to the app with
 * reminder UTMs, so the browser session is classified `reminder_email` too.
 */
@Controller('r')
@Public()
export class RemindersController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly clock: Clock,
  ) {}

  @Get(':token')
  async open(@Param('token') token: string, @Res() res: Response): Promise<void> {
    const nowS = Math.floor(this.clock.now().getTime() / 1000);
    const link = verifyReminderLink(token, this.env.REMINDER_LINK_SECRET, nowS);
    const campaign = link?.type === 'streak_at_risk' ? 'reminder_streak' : 'reminder_daily';
    const target = new URL('/dashboard', this.env.WEB_ORIGIN);
    target.search = new URLSearchParams({
      utm_source: 'habitloop',
      utm_medium: 'email',
      utm_campaign: campaign,
    }).toString();

    // Invalid or expired links still redirect (the user wants the app), they just are not tracked.
    if (link) {
      const user = await this.prisma.db.user.findUnique({ where: { id: link.userId } });
      if (user) {
        this.analytics.track(
          'reminder_email_clicked',
          { reminder_type: link.type, ...(link.habitId && { habit_id: link.habitId }) },
          { user },
        );
      }
    }
    res.redirect(302, target.toString());
  }
}
