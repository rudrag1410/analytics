import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, eventsNamed, signedInClient, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

async function habitFor(frequency: 'daily' | 'weekly' = 'daily', timezone = 'UTC') {
  const { agent, user } = await signedInClient(t, { timezone });
  const { body } = await agent.post('/v1/habits').send({ name: 'Meditate', frequency }).expect(201);
  return { agent, user, habitId: body.id as string };
}

describe('POST /v1/habits/:id/checkins', () => {
  it('checks in for today and reports the streak', async () => {
    const { agent, habitId } = await habitFor();
    const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    expect(res.body).toMatchObject({
      checkin: { date: '2026-12-11' },
      habit: {
        current_streak: 1,
        longest_streak: 1,
        done_for_period: true,
        last_checkin_date: '2026-12-11',
      },
      milestone: null,
    });
  });

  it('rejects a second check-in for the same day', async () => {
    const { agent, habitId } = await habitFor();
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(409);
    expect(res.body.error.code).toBe('ALREADY_CHECKED_IN');
    expect(eventsNamed(t.dest.ga4, 'checkin_completed')).toHaveLength(1);
  });

  it('accepts yesterday, rejects older and future dates', async () => {
    const { agent, habitId } = await habitFor();
    await agent.post(`/v1/habits/${habitId}/checkins`).send({ date: '2026-12-10' }).expect(201);
    for (const date of ['2026-12-09', '2026-12-12']) {
      const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({ date }).expect(400);
      expect(res.body.error.code).toBe('INVALID_CHECKIN_DATE');
    }
  });

  it("uses the user's time zone for today", async () => {
    // 23:30 UTC on Dec 11 is already Dec 12 in Tokyo.
    t.clock.set('2026-12-11T23:30:00Z');
    const { agent, habitId } = await habitFor('daily', 'Asia/Tokyo');
    const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    expect(res.body.checkin.date).toBe('2026-12-12');
  });

  it('builds a daily streak, fires the 3-day milestone once, and resets after a gap', async () => {
    const { agent, habitId } = await habitFor();
    const streaks: number[] = [];
    const milestones: (number | null)[] = [];
    for (let day = 0; day < 4; day++) {
      const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
      streaks.push(res.body.habit.current_streak);
      milestones.push(res.body.milestone);
      t.clock.advanceDays(1);
    }
    expect(streaks).toEqual([1, 2, 3, 4]);
    expect(milestones).toEqual([null, null, 3, null]);

    const checkinEvents = eventsNamed(t.dest.ga4, 'checkin_completed');
    expect(checkinEvents.map((e) => e.properties.streak_length)).toEqual([1, 2, 3, 4]);
    expect(checkinEvents.map((e) => e.properties.is_first_ever)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(eventsNamed(t.dest.ga4, 'streak_milestone_reached').map((e) => e.properties)).toEqual([
      { habit_id: habitId, streak_length: 3 },
    ]);

    // Skip a day: streak breaks, longest is remembered.
    t.clock.advanceDays(1);
    const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    expect(res.body.habit).toMatchObject({ current_streak: 1, longest_streak: 4 });

    // Rebuilding to 3 does not re-fire the milestone.
    for (let i = 0; i < 2; i++) {
      t.clock.advanceDays(1);
      await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    }
    expect(eventsNamed(t.dest.ga4, 'streak_milestone_reached')).toHaveLength(1);
  });

  it('keeps a streak alive until the end of the next day', async () => {
    const { agent, habitId } = await habitFor();
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    t.clock.advanceDays(1);
    const list = await agent.get('/v1/habits').expect(200);
    expect(list.body.habits[0]).toMatchObject({ current_streak: 1, done_for_period: false });
    t.clock.advanceDays(1);
    expect((await agent.get('/v1/habits')).body.habits[0].current_streak).toBe(0);
  });

  it('counts weekly streaks by ISO week', async () => {
    const { agent, habitId } = await habitFor('weekly');
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201); // Fri, week of Dec 7
    t.clock.advanceDays(4); // Tue Dec 15, next week
    const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    expect(res.body.habit).toMatchObject({ current_streak: 2, done_for_period: true });
  });

  it('undoes a check-in', async () => {
    const { agent, habitId } = await habitFor();
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    await agent.delete(`/v1/habits/${habitId}/checkins/2026-12-11`).expect(204);
    expect((await agent.get(`/v1/habits/${habitId}`)).body.current_streak).toBe(0);
    await agent.delete(`/v1/habits/${habitId}/checkins/2026-12-11`).expect(404);
  });
});

describe('activation: first check-in within 24 hours of signup', () => {
  it('fires user_activated once when the first check-in is within 24h of signup', async () => {
    const { agent, habitId, user } = await habitFor();
    t.clock.advanceHours(5);
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    t.clock.advanceDays(1);
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);

    const activated = eventsNamed(t.dest.ga4, 'user_activated');
    expect(activated.map((e) => e.properties)).toEqual([
      { hours_since_signup: 5, habit_id: habitId },
    ]);
    const row = await t.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.activatedAt).not.toBeNull();
    expect(t.dest.ga4.records).toContainEqual({
      type: 'identify',
      userId: user.id,
      traits: { activated: true },
    });
  });

  it('does not fire when the first check-in comes after 24h', async () => {
    const { agent, habitId } = await habitFor();
    t.clock.advanceHours(25);
    const res = await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    expect(res.body.checkin).toBeDefined();
    expect(eventsNamed(t.dest.ga4, 'user_activated')).toHaveLength(0);
    expect(eventsNamed(t.dest.ga4, 'checkin_completed')[0]?.properties.is_first_ever).toBe(true);
  });

  it('is_first_ever stays false after undoing the first check-in', async () => {
    const { agent, habitId } = await habitFor();
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    await agent.delete(`/v1/habits/${habitId}/checkins/2026-12-11`).expect(204);
    await agent.post(`/v1/habits/${habitId}/checkins`).send({}).expect(201);
    const firsts = eventsNamed(t.dest.ga4, 'checkin_completed').map(
      (e) => e.properties.is_first_ever,
    );
    expect(firsts).toEqual([true, false]);
    expect(eventsNamed(t.dest.ga4, 'user_activated')).toHaveLength(1);
  });
});
