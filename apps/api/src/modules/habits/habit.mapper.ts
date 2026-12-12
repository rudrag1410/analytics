import { computeStreaks, localDate, type HabitResponse } from '@habitloop/contracts';
import type { Habit } from '@habitloop/db';

export type HabitWithDates = Habit & { checkins: { date: Date }[] };

export const toFrequency = (f: Habit['frequency']): 'daily' | 'weekly' =>
  f === 'WEEKLY' ? 'weekly' : 'daily';
export const fromFrequency = (f: 'daily' | 'weekly'): Habit['frequency'] =>
  f === 'weekly' ? 'WEEKLY' : 'DAILY';

/** Prisma returns @db.Date as UTC midnight. */
export const dateToString = (d: Date) => d.toISOString().slice(0, 10);
export const stringToDate = (s: string) => new Date(`${s}T00:00:00Z`);

export function toHabitResponse(habit: HabitWithDates, timezone: string, now: Date): HabitResponse {
  const dates = habit.checkins.map((c) => dateToString(c.date)).sort();
  const streak = computeStreaks(dates, toFrequency(habit.frequency), localDate(now, timezone));
  return {
    id: habit.id,
    name: habit.name,
    frequency: toFrequency(habit.frequency),
    reminder_at: habit.reminderAt,
    current_streak: streak.current,
    longest_streak: Math.max(streak.longest, habit.longestStreak),
    done_for_period: streak.doneForPeriod,
    last_checkin_date: dates.at(-1) ?? null,
    created_at: habit.createdAt.toISOString(),
  };
}
