import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, eventsNamed, signedInClient, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('POST /v1/onboarding/complete', () => {
  it('marks the user onboarded and emits onboarding_completed once', async () => {
    const { agent } = await signedInClient(t);
    await agent
      .post('/v1/habits')
      .send({ name: 'Walk', reminder_at: '07:30', created_in: 'onboarding' });
    t.clock.advanceHours(0.05); // 3 minutes

    const res = await agent
      .post('/v1/onboarding/complete')
      .send({ goal: 'health', timezone: 'Europe/Paris' })
      .expect(200);
    expect(res.body).toMatchObject({ onboarded: true, goal: 'health', timezone: 'Europe/Paris' });

    await agent.post('/v1/onboarding/complete').send({ goal: 'learning' }).expect(200);
    const events = eventsNamed(t.dest.ga4, 'onboarding_completed');
    expect(events.map((e) => e.properties)).toEqual([
      { duration_total_ms: 180_000, goal: 'health', has_reminder: true },
    ]);
    expect((await agent.get('/v1/me')).body.goal).toBe('health'); // second call changed nothing
  });

  it('reports has_reminder false when no habit has a reminder', async () => {
    const { agent } = await signedInClient(t);
    await agent.post('/v1/onboarding/complete').send({ goal: 'other' }).expect(200);
    expect(eventsNamed(t.dest.ga4, 'onboarding_completed')[0]?.properties.has_reminder).toBe(false);
  });

  it('validates the goal and requires a session', async () => {
    const { agent } = await signedInClient(t);
    await agent.post('/v1/onboarding/complete').send({ goal: 'fame' }).expect(400);
    await t.client().post('/v1/onboarding/complete').send({ goal: 'health' }).expect(401);
  });
});
