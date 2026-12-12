import { HttpStatus, Injectable } from '@nestjs/common';
import {
  computeStreaks,
  daysBetween,
  localDate,
  newMilestone,
  STREAK_MILESTONES,
  type CheckinResponse,
} from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { ApiException } from '../../common/api-exception';
import { Clock } from '../../common/clock';
import type { RequestAnalytics } from '../../common/request-context';
import { AnalyticsService } from '../analytics/analytics.service';
import { dateToString, stringToDate, toFrequency, toHabitResponse } from '../habits/habit.mapper';
import { HabitsService } from '../habits/habits.service';
import { isUniqueViolation, PrismaService } from '../prisma/prisma.service';

/** Activation window (docs/ANALYTICS.md §4). */
const ACTIVATION_WINDOW_MS = 24 * 3_600_000;

@Injectable()
export class CheckinsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly habits: HabitsService,
    private readonly analytics: AnalyticsService,
    private readonly clock: Clock,
  ) {}

  async create(
    user: User,
    habitId: string,
    requestedDate: string | undefined,
    request: RequestAnalytics,
  ): Promise<CheckinResponse> {
    const habit = await this.habits.findOwned(user, habitId);
    const now = this.clock.now();
    const today = localDate(now, user.timezone);
    const date = requestedDate ?? today;
    const age = daysBetween(date, today);
    if (age < 0 || age > 1) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'INVALID_CHECKIN_DATE',
        'You can check in for today or yesterday only',
      );
    }

    const frequency = toFrequency(habit.frequency);
    let result;
    try {
      result = await this.prisma.db.$transaction(async (tx) => {
        const checkin = await tx.checkin.create({
          data: { habitId, date: stringToDate(date), createdAt: now },
        });
        const dates = [...habit.checkins.map((c) => dateToString(c.date)), date];
        const streak = computeStreaks(dates, frequency, today);
        const milestone = newMilestone(streak.current, habit.longestStreak, STREAK_MILESTONES);
        const updated = await tx.habit.update({
          where: { id: habitId },
          data: { longestStreak: Math.max(habit.longestStreak, streak.current) },
          include: { checkins: { select: { date: true } } },
        });
        // Atomic "first check-in ever" claim: only one request can flip null → now.
        const first = await tx.user.updateMany({
          where: { id: user.id, firstCheckinAt: null },
          data: { firstCheckinAt: now },
        });
        const isFirstEver = first.count === 1;
        const activated =
          isFirstEver && now.getTime() - user.createdAt.getTime() <= ACTIVATION_WINDOW_MS;
        if (activated) {
          await tx.user.update({ where: { id: user.id }, data: { activatedAt: now } });
        }
        return { checkin, updated, streak, milestone, isFirstEver, activated };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(HttpStatus.CONFLICT, 'ALREADY_CHECKED_IN', 'Already checked in');
      }
      throw error;
    }

    const { checkin, updated, streak, milestone, isFirstEver, activated } = result;
    const actor = { user, request };
    this.analytics.track(
      'checkin_completed',
      {
        habit_id: habitId,
        is_first_ever: isFirstEver,
        streak_length: Math.max(1, streak.current),
        frequency,
      },
      actor,
    );
    if (milestone !== null) {
      this.analytics.track(
        'streak_milestone_reached',
        { habit_id: habitId, streak_length: milestone as 3 | 7 | 30 | 100 },
        actor,
      );
      this.analytics.identify(actor, { longest_streak: updated.longestStreak });
    }
    if (activated) {
      const hours = (now.getTime() - user.createdAt.getTime()) / 3_600_000;
      this.analytics.track(
        'user_activated',
        { hours_since_signup: Math.round(hours * 10) / 10, habit_id: habitId },
        actor,
      );
      this.analytics.identify(actor, { activated: true });
    }

    return {
      checkin: { id: checkin.id, date },
      habit: toHabitResponse(updated, user.timezone, now),
      milestone,
    };
  }

  /** Undo a check-in. Milestones already reached are not re-fired (longestStreak is kept). */
  async remove(user: User, habitId: string, date: string): Promise<void> {
    await this.habits.findOwned(user, habitId);
    const { count } = await this.prisma.db.checkin.deleteMany({
      where: { habitId, date: stringToDate(date) },
    });
    if (count === 0) throw ApiException.notFound('Check-in');
  }
}
