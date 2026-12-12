import { describe, expect, it } from 'vitest';
import { STREAK_MILESTONES } from './common';
import { addDays, daysBetween, localDate, startOfIsoWeek } from './dates';
import { computeStreaks, newMilestone } from './streaks';

const TODAY = '2026-12-11'; // a Friday

describe('dates', () => {
  it('computes the local date in a time zone', () => {
    const instant = new Date('2026-12-11T23:30:00Z');
    expect(localDate(instant, 'UTC')).toBe('2026-12-11');
    expect(localDate(instant, 'Asia/Tokyo')).toBe('2026-12-12');
    expect(localDate(instant, 'America/Los_Angeles')).toBe('2026-12-11');
  });

  it('does day arithmetic across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(daysBetween('2026-12-01', '2026-12-11')).toBe(10);
  });

  it('finds the Monday of the ISO week', () => {
    expect(startOfIsoWeek('2026-12-11')).toBe('2026-12-07');
    expect(startOfIsoWeek('2026-12-07')).toBe('2026-12-07');
    expect(startOfIsoWeek('2026-12-13')).toBe('2026-12-07'); // Sunday
  });
});

describe('computeStreaks (daily)', () => {
  const streak = (dates: string[]) => computeStreaks(dates, 'daily', TODAY);

  it('is zero with no check-ins', () => {
    expect(streak([])).toEqual({ current: 0, longest: 0, doneForPeriod: false });
  });

  it('counts consecutive days ending today', () => {
    expect(streak(['2026-12-09', '2026-12-10', '2026-12-11'])).toEqual({
      current: 3,
      longest: 3,
      doneForPeriod: true,
    });
  });

  it('keeps the streak alive when today is not done yet', () => {
    expect(streak(['2026-12-09', '2026-12-10'])).toEqual({
      current: 2,
      longest: 2,
      doneForPeriod: false,
    });
  });

  it('breaks after a missed day but remembers the longest', () => {
    expect(streak(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-09'])).toEqual({
      current: 0,
      longest: 3,
      doneForPeriod: false,
    });
  });

  it('ignores duplicates, ordering and future dates', () => {
    expect(streak(['2026-12-11', '2026-12-10', '2026-12-11', '2026-12-12']).current).toBe(2);
  });
});

describe('computeStreaks (weekly)', () => {
  const streak = (dates: string[]) => computeStreaks(dates, 'weekly', TODAY);

  it('counts consecutive ISO weeks, any day of the week', () => {
    // weeks of Nov 23, Nov 30, Dec 7
    expect(streak(['2026-11-23', '2026-12-05', '2026-12-08'])).toEqual({
      current: 3,
      longest: 3,
      doneForPeriod: true,
    });
  });

  it('stays alive through the week after the last check-in', () => {
    expect(streak(['2026-12-02'])).toEqual({ current: 1, longest: 1, doneForPeriod: false });
  });

  it('breaks after a skipped week', () => {
    expect(streak(['2026-11-20']).current).toBe(0);
  });

  it('counts several check-ins in one week once', () => {
    expect(streak(['2026-12-07', '2026-12-08', '2026-12-09']).current).toBe(1);
  });
});

describe('newMilestone', () => {
  it('fires when the streak first reaches a milestone', () => {
    expect(newMilestone(7, 6, STREAK_MILESTONES)).toBe(7);
  });

  it('does not fire again for a streak that was already reached before', () => {
    expect(newMilestone(7, 10, STREAK_MILESTONES)).toBeNull();
  });

  it('ignores non-milestone lengths', () => {
    expect(newMilestone(5, 4, STREAK_MILESTONES)).toBeNull();
  });
});
