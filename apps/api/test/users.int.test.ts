import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('/v1/me', () => {
  it('updates name, time zone and analytics consent', async () => {
    const { agent } = await signedInClient(t, { analytics_consent: false });
    const res = await agent
      .patch('/v1/me')
      .send({ name: 'New Name', timezone: 'Asia/Tokyo', analytics_consent: true })
      .expect(200);
    expect(res.body).toMatchObject({
      name: 'New Name',
      timezone: 'Asia/Tokyo',
      analytics_consent: true,
    });
  });

  it('rejects unknown fields (no mass assignment of plan)', async () => {
    const { agent } = await signedInClient(t);
    const res = await agent.patch('/v1/me').send({ plan: 'pro' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('deletes the account with its habits, sessions and analytics rows', async () => {
    const { agent, user } = await signedInClient(t);
    await agent.post('/v1/habits').send({ name: 'Read' }).expect(201);
    await t.prisma.analyticsEvent.create({
      data: {
        eventId: crypto.randomUUID(),
        name: 'habit_created',
        userId: user.id,
        properties: {},
        source: 'server',
        occurredAt: new Date(),
      },
    });

    await agent.delete('/v1/me').expect(204);
    await agent.get('/v1/me').expect(401);
    expect(await t.prisma.user.count()).toBe(0);
    expect(await t.prisma.habit.count()).toBe(0);
    expect(await t.prisma.session.count()).toBe(0);
    expect(await t.prisma.analyticsEvent.count()).toBe(0);
  });
});
