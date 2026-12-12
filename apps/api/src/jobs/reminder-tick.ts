import { signReminderLink } from '@habitloop/analytics/server';
import { computeStreaks, localDate } from '@habitloop/contracts';
import type { PrismaClient } from '@habitloop/db';

/** Minimal mail transport (nodemailer in production, in-memory in tests). */
export interface Mailer {
  send(message: { to: string; subject: string; text: string; html: string }): Promise<void>;
}

export interface ReminderOptions {
  db: PrismaClient;
  mailer: Mailer;
  /** Public web origin; links go through the same-origin /v1 rewrite. */
  webOrigin: string;
  linkSecret: string;
}

/** A due reminder is sent if the tick runs within this long after its time (covers restarts and deploys). */
export const REMINDER_WINDOW_MIN = 60;
/** Local time of the streak-at-risk nudge, and the streak it protects. */
export const STREAK_AT_RISK_AT = '20:00';
export const STREAK_AT_RISK_MIN_STREAK = 3;

/** Local "HH:mm" of an instant in a time zone. */
export function localTime(instant: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** True when `now` is at or up to REMINDER_WINDOW_MIN after `at` (same local day). */
export const isDue = (now: string, at: string) =>
  minutes(now) >= minutes(at) && minutes(now) < minutes(at) + REMINDER_WINDOW_MIN;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface TickResult {
  sent: number;
  failed: number;
}

/**
 * One scheduler tick (every 5 minutes):
 * - `daily`: at each habit's reminder time, if the habit is not done for its period yet;
 * - `streak_at_risk`: at 20:00 local, for daily habits on a streak of 3+ not checked in today.
 * At most one of each per habit per local day (`reminder_logs` unique key, claimed before sending;
 * released again if sending fails, so the next tick retries).
 */
export async function runReminderTick(now: Date, opts: ReminderOptions): Promise<TickResult> {
  const { db } = opts;
  const habits = await db.habit.findMany({
    where: {
      archivedAt: null,
      user: { emailReminders: true, onboardedAt: { not: null } },
    },
    include: { user: true, checkins: { select: { date: true } } },
  });

  const result: TickResult = { sent: 0, failed: 0 };
  for (const habit of habits) {
    const tz = habit.user.timezone;
    const today = localDate(now, tz);
    const time = localTime(now, tz);
    const frequency = habit.frequency === 'WEEKLY' ? 'weekly' : 'daily';
    const dates = habit.checkins.map((c) => c.date.toISOString().slice(0, 10)).sort();
    const streak = computeStreaks(dates, frequency, today);
    if (streak.doneForPeriod) continue;

    const due: ('DAILY' | 'STREAK_AT_RISK')[] = [];
    if (habit.reminderAt && isDue(time, habit.reminderAt)) due.push('DAILY');
    if (
      frequency === 'daily' &&
      streak.current >= STREAK_AT_RISK_MIN_STREAK &&
      isDue(time, STREAK_AT_RISK_AT)
    ) {
      due.push('STREAK_AT_RISK');
    }

    for (const type of due) {
      const localDay = new Date(`${today}T00:00:00Z`);
      const claimed = await db.reminderLog.createMany({
        data: [{ userId: habit.userId, habitId: habit.id, type, localDate: localDay }],
        skipDuplicates: true,
      });
      if (claimed.count === 0) continue; // already sent today

      const linkType = type === 'DAILY' ? 'daily' : 'streak_at_risk';
      const token = signReminderLink(
        {
          userId: habit.userId,
          habitId: habit.id,
          type: linkType,
          issuedAt: Math.floor(now.getTime() / 1000),
        },
        opts.linkSecret,
      );
      const link = `${opts.webOrigin}/v1/r/${token}`;
      const name = habit.name;
      const subject =
        type === 'DAILY' ? `Time for: ${name}` : `Keep your ${streak.current}-day streak: ${name}`;
      const lead =
        type === 'DAILY'
          ? `It is time for “${name}”.`
          : `You are on a ${streak.current}-day streak with “${name}”. Check in today to keep it.`;
      try {
        await opts.mailer.send({
          to: habit.user.email,
          subject,
          text: `${lead}\n\nCheck in: ${link}\n\nTurn reminders off in Settings.`,
          html: `<p>${escapeHtml(lead)}</p><p><a href="${link}">Check in now</a></p><p style="color:#666">Turn reminders off in Settings.</p>`,
        });
        result.sent += 1;
      } catch {
        await db.reminderLog.deleteMany({
          where: { habitId: habit.id, type, localDate: localDay },
        });
        result.failed += 1;
      }
    }
  }
  return result;
}
