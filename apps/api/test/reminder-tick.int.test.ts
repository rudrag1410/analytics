import { randomUUID } from 'node:crypto';
import { verifyReminderLink } from '@habitloop/analytics/server';
import { createPrismaClient, type PrismaClient } from '@habitloop/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { isDue, localTime, runReminderTick, type Mailer } from '../src/jobs/reminder-tick';

const SECRET = 'a-test-secret-that-is-long-enough-for-hmac';
let db: PrismaClient;
let sent: Parameters<Mailer['send']>[0][];
let failNext = false;
const mailer: Mailer = {
  async send(m) {
    if (failNext) {
      failNext = false;
      throw new Error('SMTP down');
    }
    sent.push(m);
  },
};
const userIds: string[] = [];
const tick = (iso: string) =>
  runReminderTick(new Date(iso), { db, mailer, webOrigin: 'https://app.test', linkSecret: SECRET });

async function user(opts: { timezone?: string; emailReminders?: boolean } = {}) {
  const id = randomUUID();
  userIds.push(id);
  await db.user.create({
    data: {
      id,
      email: `${id}@example.com`,
      timezone: opts.timezone ?? 'UTC',
      emailReminders: opts.emailReminders ?? true,
      onboardedAt: new Date('2026-12-01T00:00:00Z'),
    },
  });
  return id;
}
async function habit(userId: string, reminderAt: string | null, checkins: string[] = []) {
  return db.habit.create({
    data: {
      userId,
      name: 'Read <b>',
      reminderAt,
      checkins: { create: checkins.map((d) => ({ date: new Date(`${d}T00:00:00Z`) })) },
    },
  });
}

beforeAll(() => {
  db = createPrismaClient(process.env.DATABASE_URL!);
});
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.$disconnect();
});
beforeEach(async () => {
  sent = [];
  await db.user.deleteMany({ where: { id: { in: userIds } } });
});

describe('reminder helpers', () => {
  it('computes local time and the due window', () => {
    expect(localTime(new Date('2026-12-11T08:30:00Z'), 'Asia/Kolkata')).toBe('14:00');
    expect(isDue('08:00', '08:00')).toBe(true);
    expect(isDue('08:59', '08:00')).toBe(true);
    expect(isDue('09:00', '08:00')).toBe(false);
    expect(isDue('07:59', '08:00')).toBe(false);
  });
});

describe('runReminderTick', () => {
  it('sends a due daily reminder once per day, with a signed tracked link', async () => {
    const u = await user();
    const h = await habit(u, '08:00');
    expect((await tick('2026-12-11T07:55:00Z')).sent).toBe(0); // not yet
    expect((await tick('2026-12-11T08:00:00Z')).sent).toBe(1);
    expect((await tick('2026-12-11T08:05:00Z')).sent).toBe(0); // already sent today
    expect((await tick('2026-12-12T08:05:00Z')).sent).toBe(1); // next day

    const mail = sent[0]!;
    expect(mail).toMatchObject({ to: `${u}@example.com`, subject: 'Time for: Read <b>' });
    expect(mail.html).toContain('Read &#60;b&#62;'); // user text escaped
    const token = /\/v1\/r\/([\w.-]+)/.exec(mail.text)![1]!;
    expect(mail.text).toContain(`https://app.test/v1/r/${token}`);
    expect(verifyReminderLink(token, SECRET, Date.parse('2026-12-11T08:01:00Z') / 1000)).toEqual({
      userId: u,
      habitId: h.id,
      type: 'daily',
      issuedAt: Date.parse('2026-12-11T08:00:00Z') / 1000,
    });
  });

  it('honors the user time zone, opt-out, completion and archived habits', async () => {
    const tokyo = await user({ timezone: 'Asia/Tokyo' }); // 08:00 JST = 23:00 UTC the day before
    await habit(tokyo, '08:00');
    const optedOut = await user({ emailReminders: false });
    await habit(optedOut, '23:00');
    const done = await user();
    await habit(done, '23:00', ['2026-12-10']);
    const archived = await user();
    await db.habit.update({
      where: { id: (await habit(archived, '23:00')).id },
      data: { archivedAt: new Date() },
    });

    await tick('2026-12-10T23:00:00Z');
    expect(sent.map((m) => m.to)).toEqual([`${tokyo}@example.com`]);
  });

  it('nudges a 3+ day streak at 20:00 when today is not checked in', async () => {
    const u = await user();
    await habit(u, null, ['2026-12-08', '2026-12-09', '2026-12-10']);
    const short = await user();
    await habit(short, null, ['2026-12-10']);
    await tick('2026-12-11T20:10:00Z');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: `${u}@example.com`,
      subject: 'Keep your 3-day streak: Read <b>',
    });
  });

  it('releases the claim when sending fails, so the next tick retries', async () => {
    const u = await user();
    await habit(u, '08:00');
    failNext = true;
    expect(await tick('2026-12-11T08:00:00Z')).toEqual({ sent: 0, failed: 1 });
    expect(await tick('2026-12-11T08:05:00Z')).toEqual({ sent: 1, failed: 0 });
  });
});
