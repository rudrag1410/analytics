import { HttpStatus, Injectable } from '@nestjs/common';
import {
  daysBetween,
  FREE_HABIT_LIMIT,
  localDate,
  type HabitResponse,
  type UpdateHabitRequest,
} from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import type { createHabitRequestSchema } from '@habitloop/contracts';
import type { z } from 'zod';
import { ApiException } from '../../common/api-exception';
import { Clock } from '../../common/clock';
import type { RequestAnalytics } from '../../common/request-context';
import { AnalyticsService } from '../analytics/analytics.service';
import { PrismaService } from '../prisma/prisma.service';
import { fromFrequency, toFrequency, toHabitResponse, type HabitWithDates } from './habit.mapper';

type CreateHabit = z.output<typeof createHabitRequestSchema>;
const withDates = { checkins: { select: { date: true } } } as const;

@Injectable()
export class HabitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly clock: Clock,
  ) {}

  async list(user: User): Promise<HabitResponse[]> {
    const habits = await this.prisma.db.habit.findMany({
      where: { userId: user.id, archivedAt: null },
      include: withDates,
      orderBy: { createdAt: 'asc' },
    });
    const now = this.clock.now();
    return habits.map((h) => toHabitResponse(h, user.timezone, now));
  }

  async get(user: User, id: string): Promise<HabitResponse> {
    return toHabitResponse(await this.findOwned(user, id), user.timezone, this.clock.now());
  }

  /** An active habit owned by the user, or 404 (never reveals other users' habits). */
  async findOwned(user: User, id: string): Promise<HabitWithDates> {
    const habit = await this.prisma.db.habit.findFirst({
      where: { id, userId: user.id, archivedAt: null },
      include: withDates,
    });
    if (!habit) throw ApiException.notFound('Habit');
    return habit;
  }

  async create(user: User, input: CreateHabit, request: RequestAnalytics): Promise<HabitResponse> {
    const now = this.clock.now();
    const result = await this.prisma.db.$transaction(async (tx) => {
      // Lock the user row so concurrent creates cannot exceed the plan limit.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;
      const [active, total] = await Promise.all([
        tx.habit.count({ where: { userId: user.id, archivedAt: null } }),
        tx.habit.count({ where: { userId: user.id } }),
      ]);
      if (user.plan === 'FREE' && active >= FREE_HABIT_LIMIT)
        return { kind: 'limited', active } as const;
      const habit = await tx.habit.create({
        data: {
          userId: user.id,
          name: input.name,
          frequency: fromFrequency(input.frequency),
          reminderAt: input.reminder_at ?? null,
          createdAt: now,
        },
        include: withDates,
      });
      return { kind: 'created', habit, isFirst: total === 0, habitCount: active + 1 } as const;
    });

    const actor = { user, request };
    if (result.kind === 'limited') {
      this.analytics.track(
        'habit_limit_reached',
        { habit_count: result.active, plan_limit: FREE_HABIT_LIMIT },
        actor,
      );
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'HABIT_LIMIT_REACHED',
        `The free plan allows ${FREE_HABIT_LIMIT} active habits`,
        { limit: FREE_HABIT_LIMIT },
      );
    }

    const { habit, isFirst, habitCount } = result;
    this.analytics.track(
      'habit_created',
      {
        habit_id: habit.id,
        is_first: isFirst,
        frequency: toFrequency(habit.frequency),
        has_reminder: habit.reminderAt !== null,
        habit_count: habitCount,
        created_in: input.created_in,
      },
      actor,
    );
    this.analytics.identify(actor, { habit_count: habitCount });
    return toHabitResponse(habit, user.timezone, now);
  }

  async update(user: User, id: string, input: UpdateHabitRequest): Promise<HabitResponse> {
    await this.findOwned(user, id);
    const habit = await this.prisma.db.habit.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.frequency !== undefined && { frequency: fromFrequency(input.frequency) }),
        ...(input.reminder_at !== undefined && { reminderAt: input.reminder_at }),
      },
      include: withDates,
    });
    return toHabitResponse(habit, user.timezone, this.clock.now());
  }

  /** Soft delete: keeps check-in history, frees a plan slot. */
  async archive(user: User, id: string, request: RequestAnalytics): Promise<void> {
    const habit = await this.findOwned(user, id);
    const now = this.clock.now();
    await this.prisma.db.habit.update({ where: { id }, data: { archivedAt: now } });
    const habitCount = await this.prisma.db.habit.count({
      where: { userId: user.id, archivedAt: null },
    });

    const actor = { user, request };
    this.analytics.track(
      'habit_archived',
      {
        habit_id: habit.id,
        habit_age_days: Math.max(
          0,
          daysBetween(localDate(habit.createdAt, user.timezone), localDate(now, user.timezone)),
        ),
        total_checkins: habit.checkins.length,
        habit_count: habitCount,
      },
      actor,
    );
    this.analytics.identify(actor, { habit_count: habitCount });
  }
}
