import type { Frequency } from './common';
import { addDays, startOfIsoWeek } from './dates';

export interface StreakSummary {
  /** Consecutive periods with a check-in, ending this period or the previous one. */
  current: number;
  longest: number;
  /** Checked in for the current period (today, or this ISO week for weekly habits). */
  doneForPeriod: boolean;
}

/**
 * Streaks over local dates (YYYY-MM-DD). A daily streak counts consecutive days; a weekly streak
 * counts consecutive ISO weeks (Monday start) with at least one check-in. A streak stays alive
 * until the end of the period after the last check-in, so not having checked in *yet* today does
 * not break it. Dates after `today` are ignored.
 */
export function computeStreaks(
  dates: readonly string[],
  frequency: Frequency,
  today: string,
): StreakSummary {
  const step = frequency === 'daily' ? 1 : 7;
  const period = (d: string) => (frequency === 'daily' ? d : startOfIsoWeek(d));
  const keys = [...new Set(dates.filter((d) => d <= today).map(period))].sort();

  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const key of keys) {
    run = prev !== null && addDays(prev, step) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = key;
  }

  const now = period(today);
  const last = keys.at(-1);
  const alive = last === now || last === addDays(now, -step);
  return { current: alive ? run : 0, longest, doneForPeriod: last === now };
}

/** The milestone newly reached when a streak grows from `previousBest` to `streak`, if any. */
export function newMilestone(
  streak: number,
  previousBest: number,
  milestones: readonly number[],
): number | null {
  return streak > previousBest && milestones.includes(streak) ? streak : null;
}
