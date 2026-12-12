import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, eventsNamed, signedInClient, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('habit CRUD', () => {
  it('creates, lists, gets, updates and archives a habit', async () => {
    const { agent } = await signedInClient(t);

    const created = await agent
      .post('/v1/habits')
      .send({ name: '  Read 10 pages ', frequency: 'daily', reminder_at: '08:30' })
      .expect(201);
    expect(created.body).toMatchObject({
      name: 'Read 10 pages',
      frequency: 'daily',
      reminder_at: '08:30',
      current_streak: 0,
      longest_streak: 0,
      done_for_period: false,
      last_checkin_date: null,
    });
    const id = created.body.id;

    const list = await agent.get('/v1/habits').expect(200);
    expect(list.body.habits.map((h: { id: string }) => h.id)).toEqual([id]);
    await agent.get(`/v1/habits/${id}`).expect(200);

    const updated = await agent
      .patch(`/v1/habits/${id}`)
      .send({ name: 'Read 20 pages', frequency: 'weekly', reminder_at: null })
      .expect(200);
    expect(updated.body).toMatchObject({
      name: 'Read 20 pages',
      frequency: 'weekly',
      reminder_at: null,
    });

    await agent.delete(`/v1/habits/${id}`).expect(204);
    await agent.get(`/v1/habits/${id}`).expect(404);
    expect((await agent.get('/v1/habits')).body.habits).toEqual([]);
    expect(await t.prisma.habit.count()).toBe(1); // soft-deleted
  });

  it('emits habit_created with is_first and habit_count, and habit_archived', async () => {
    const { agent } = await signedInClient(t);
    const a = await agent.post('/v1/habits').send({ name: 'A', created_in: 'onboarding' });
    await agent.post('/v1/habits').send({ name: 'B', frequency: 'weekly', reminder_at: '07:00' });

    const created = eventsNamed(t.dest.ga4, 'habit_created').map((e) => e.properties);
    expect(created).toEqual([
      {
        habit_id: a.body.id,
        is_first: true,
        frequency: 'daily',
        has_reminder: false,
        habit_count: 1,
        created_in: 'onboarding',
      },
      expect.objectContaining({
        is_first: false,
        habit_count: 2,
        frequency: 'weekly',
        has_reminder: true,
      }),
    ]);

    await agent.delete(`/v1/habits/${a.body.id}`).expect(204);
    expect(eventsNamed(t.dest.ga4, 'habit_archived')[0]?.properties).toEqual({
      habit_id: a.body.id,
      habit_age_days: 0,
      total_checkins: 0,
      habit_count: 1,
    });
  });

  it('validates input and ids', async () => {
    const { agent } = await signedInClient(t);
    const res = await agent
      .post('/v1/habits')
      .send({ name: '', frequency: 'hourly', reminder_at: '25:00' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    await agent.get('/v1/habits/not-a-uuid').expect(400);
  });

  it("hides other users' habits", async () => {
    const owner = await signedInClient(t);
    const other = await signedInClient(t);
    const { body } = await owner.agent.post('/v1/habits').send({ name: 'Mine' }).expect(201);
    await other.agent.get(`/v1/habits/${body.id}`).expect(404);
    await other.agent.patch(`/v1/habits/${body.id}`).send({ name: 'x' }).expect(404);
    await other.agent.delete(`/v1/habits/${body.id}`).expect(404);
    await other.agent.post(`/v1/habits/${body.id}/checkins`).send({}).expect(404);
  });
});

describe('free plan limit', () => {
  it('allows 3 active habits, then 403 + habit_limit_reached', async () => {
    const { agent } = await signedInClient(t);
    for (const name of ['A', 'B', 'C']) await agent.post('/v1/habits').send({ name }).expect(201);

    const res = await agent.post('/v1/habits').send({ name: 'D' }).expect(403);
    expect(res.body.error).toMatchObject({ code: 'HABIT_LIMIT_REACHED', details: { limit: 3 } });
    expect(eventsNamed(t.dest.ga4, 'habit_limit_reached')[0]?.properties).toEqual({
      habit_count: 3,
      plan_limit: 3,
    });
    expect(await t.prisma.habit.count()).toBe(3);
  });

  it('frees a slot when a habit is archived', async () => {
    const { agent } = await signedInClient(t);
    const ids: string[] = [];
    for (const name of ['A', 'B', 'C'])
      ids.push((await agent.post('/v1/habits').send({ name })).body.id);
    await agent.delete(`/v1/habits/${ids[0]}`).expect(204);
    await agent.post('/v1/habits').send({ name: 'D' }).expect(201);
  });

  it('holds under concurrent creates', async () => {
    const { agent } = await signedInClient(t);
    const results = await Promise.all(
      ['A', 'B', 'C', 'D', 'E'].map((name) => agent.post('/v1/habits').send({ name })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 403)).toHaveLength(2);
  });

  it('does not limit Pro users', async () => {
    const { agent, user } = await signedInClient(t);
    await t.prisma.user.update({ where: { id: user.id }, data: { plan: 'PRO' } });
    for (const name of ['A', 'B', 'C', 'D', 'E'])
      await agent.post('/v1/habits').send({ name }).expect(201);
  });
});
