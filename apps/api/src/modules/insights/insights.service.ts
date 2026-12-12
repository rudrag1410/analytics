import { Injectable } from '@nestjs/common';
import {
  addDays,
  computeStreaks,
  daysBetween,
  localDate,
  startOfIsoWeek,
  type InsightsRange,
  type InsightsResponse,
} from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { Clock } from '../../common/clock';
import type { RequestAnalytics } from '../../common/request-context';
import { AnalyticsService } from '../analytics/analytics.service';
import { dateToString, toFrequency } from '../habits/habit.mapper';
import { requirePro } from '../plan/plan.service';
import { PrismaService } from '../prisma/prisma.service';

const RANGE_DAYS: Record<Exclude<InsightsRange, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90 };

/** 0 = Monday … 6 = Sunday for a YYYY-MM-DD date. */
const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

/** A spreadsheet must never execute a cell: neutralize formula prefixes, quote everything. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analytics: AnalyticsService,
    private readonly clock: Clock,
  ) {}

  async insights(user: User, range: InsightsRange): Promise<InsightsResponse> {
    requirePro(user, 'Insights');
    const today = localDate(this.clock.now(), user.timezone);
    const habits = await this.prisma.db.habit.findMany({
      where: { userId: user.id, archivedAt: null },
      include: { checkins: { select: { date: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const created = (h: { createdAt: Date }) => localDate(h.createdAt, user.timezone);
    const earliest = habits.map(created).sort()[0] ?? today;
    const from = range === 'all' ? earliest : addDays(today, -(RANGE_DAYS[range] - 1));

    const perDay = new Map<string, number>();
    for (let d = from; d <= today; d = addDays(d, 1)) perDay.set(d, 0);
    const perWeekday = Array<number>(7).fill(0);
    let totalCheckins = 0;
    let totalPossible = 0;

    const habitStats = habits.map((h) => {
      const frequency = toFrequency(h.frequency);
      const all = h.checkins.map((c) => dateToString(c.date)).sort();
      const inRange = all.filter((d) => d >= from && d <= today);
      for (const d of inRange) {
        perDay.set(d, (perDay.get(d) ?? 0) + 1);
        perWeekday[weekday(d)]! += 1;
      }
      const start = created(h) > from ? created(h) : from;
      const days = start > today ? 0 : daysBetween(start, today) + 1;
      const possible =
        frequency === 'daily'
          ? days
          : days === 0
            ? 0
            : daysBetween(startOfIsoWeek(start), startOfIsoWeek(today)) / 7 + 1;
      totalCheckins += inRange.length;
      totalPossible += possible;
      const streak = computeStreaks(all, frequency, today);
      return {
        habit_id: h.id,
        name: h.name,
        frequency,
        checkins: inRange.length,
        completion_rate: possible === 0 ? 0 : Math.min(1, inRange.length / possible),
        current_streak: streak.current,
        longest_streak: Math.max(streak.longest, h.longestStreak),
      };
    });

    const best = Math.max(...perWeekday);
    return {
      range,
      from,
      to: today,
      totals: {
        checkins: totalCheckins,
        active_habits: habits.length,
        completion_rate: totalPossible === 0 ? 0 : Math.min(1, totalCheckins / totalPossible),
      },
      daily: [...perDay].map(([date, checkins]) => ({ date, checkins })),
      habits: habitStats,
      best_weekday: best > 0 ? perWeekday.indexOf(best) : null,
    };
  }

  /** Every check-in of the user's habits (archived included), oldest first. */
  async exportCsv(user: User, request: RequestAnalytics): Promise<string> {
    requirePro(user, 'CSV export');
    const rows = await this.prisma.db.checkin.findMany({
      where: { habit: { userId: user.id } },
      include: { habit: { select: { name: true, frequency: true, archivedAt: true } } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
    const lines = [
      'habit,frequency,archived,date,checked_in_at',
      ...rows.map((r) =>
        [
          csvCell(r.habit.name),
          toFrequency(r.habit.frequency),
          r.habit.archivedAt ? 'yes' : 'no',
          dateToString(r.date),
          r.createdAt.toISOString(),
        ].join(','),
      ),
    ];
    this.analytics.track('export_csv_requested', { row_count: rows.length }, { user, request });
    return `${lines.join('\n')}\n`;
  }
}
