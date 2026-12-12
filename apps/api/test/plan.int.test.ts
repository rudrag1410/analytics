import { signReminderLink } from '@habitloop/analytics/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEV_REMINDER_LINK_SECRET } from '../src/config/env';
import { createTestApp, eventsNamed, signedInClient, START, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('plan (no billing)', () => {
  it('upgrades once: plan_upgraded fires once, a repeat is a no-op', async () => {
    const { agent, user } = await signedInClient(t);
    t.clock.advanceDays(3);
    const res = await agent.post('/v1/plan/upgrade').send({ trigger: 'habit_limit' }).expect(200);
    expect(res.body.plan).toBe('pro');
    await agent.post('/v1/plan/upgrade').send({ trigger: 'settings' }).expect(200);

    const events = eventsNamed(t.dest.ga4, 'plan_upgraded');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      user_id: user.id,
      plan: 'pro',
      properties: {
        from_plan: 'free',
        to_plan: 'pro',
        trigger: 'habit_limit',
        days_since_signup: 3,
      },
    });
    expect(t.dest.ga4.records.at(-1)).toMatchObject({
      type: 'identify',
      traits: { plan: 'pro' },
    });
  });

  it('lifts the habit limit on upgrade and restores it on downgrade', async () => {
    const { agent } = await signedInClient(t);
    for (const name of ['A', 'B', 'C']) await agent.post('/v1/habits').send({ name }).expect(201);
    await agent.post('/v1/habits').send({ name: 'D' }).expect(403);
    await agent.post('/v1/plan/upgrade').send({ trigger: 'habit_limit' }).expect(200);
    await agent.post('/v1/habits').send({ name: 'D' }).expect(201);

    t.clock.advanceDays(10);
    const res = await agent.post('/v1/plan/downgrade').send({}).expect(200);
    expect(res.body.plan).toBe('free');
    expect(eventsNamed(t.dest.ga4, 'plan_downgraded')[0]?.properties).toEqual({
      from_plan: 'pro',
      to_plan: 'free',
      tenure_days: 10,
    });
    expect(eventsNamed(t.dest.db, 'plan_downgraded')).toHaveLength(1);
    // Existing habits stay; creating more is blocked again.
    expect((await agent.get('/v1/habits').expect(200)).body.habits).toHaveLength(4);
    await agent.post('/v1/habits').send({ name: 'E' }).expect(403);
  });

  it('rejects unknown triggers and needs a session', async () => {
    const { agent } = await signedInClient(t);
    await agent.post('/v1/plan/upgrade').send({ trigger: 'checkout' }).expect(400);
    await t.client().post('/v1/plan/upgrade').send({ trigger: 'settings' }).expect(401);
  });
});

describe('insights and export (Pro)', () => {
  it('free users get PLAN_REQUIRED and nothing is tracked', async () => {
    const { agent } = await signedInClient(t);
    const res = await agent.get('/v1/insights').expect(403);
    expect(res.body.error.code).toBe('PLAN_REQUIRED');
    await agent.get('/v1/export.csv').expect(403);
    expect(eventsNamed(t.dest.db, 'export_csv_requested')).toHaveLength(0);
  });

  it('computes completion, streaks, daily series and best weekday', async () => {
    const { agent } = await signedInClient(t);
    await agent.post('/v1/plan/upgrade').send({ trigger: 'insights_locked' }).expect(200);
    const { body: habit } = await agent.post('/v1/habits').send({ name: 'Read' }).expect(201);
    // Check in on 3 consecutive days (Fri 11, Sat 12, Sun 13 December 2026).
    for (let i = 0; i < 3; i++) {
      await agent.post(`/v1/habits/${habit.id}/checkins`).send({}).expect(201);
      t.clock.advanceDays(1);
    }
    t.clock.advanceDays(-1);
    const { body } = await agent.get('/v1/insights?range=7d').expect(200);
    expect(body).toMatchObject({
      range: '7d',
      from: '2026-12-07',
      to: '2026-12-13',
      totals: { checkins: 3, active_habits: 1, completion_rate: 1 },
      habits: [{ habit_id: habit.id, checkins: 3, current_streak: 3, longest_streak: 3 }],
    });
    expect(body.daily).toHaveLength(7);
    expect(body.daily.at(-1)).toEqual({ date: '2026-12-13', checkins: 1 });
    expect(body.best_weekday).toBe(4); // ties → earliest: Friday
    await agent.get('/v1/insights?range=1y').expect(400);
  });

  it('exports a safe CSV and tracks export_csv_requested with the row count', async () => {
    const { agent } = await signedInClient(t);
    await agent.post('/v1/plan/upgrade').send({ trigger: 'export_locked' }).expect(200);
    const { body: habit } = await agent
      .post('/v1/habits')
      .send({ name: '=HYPERLINK("x") "quoted"' })
      .expect(201);
    await agent.post(`/v1/habits/${habit.id}/checkins`).send({}).expect(201);
    const res = await agent.get('/v1/export.csv').expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text.split('\n')).toEqual([
      'habit,frequency,archived,date,checked_in_at',
      `"'=HYPERLINK(""x"") ""quoted""",daily,no,2026-12-11,${START}`,
      '',
    ]);
    expect(eventsNamed(t.dest.db, 'export_csv_requested')[0]?.properties).toEqual({ row_count: 1 });
  });
});

describe('GET /v1/r/:token (reminder links)', () => {
  const issuedAt = Math.floor(Date.parse(START) / 1000);

  it('tracks reminder_email_clicked and redirects with reminder UTMs', async () => {
    const { user } = await signedInClient(t);
    const token = signReminderLink(
      { userId: user.id, type: 'daily', issuedAt },
      DEV_REMINDER_LINK_SECRET,
    );
    const res = await t.client().get(`/v1/r/${token}`).expect(302);
    expect(res.headers.location).toBe(
      'http://localhost:3000/dashboard?utm_source=habitloop&utm_medium=email&utm_campaign=reminder_daily',
    );
    const [click] = eventsNamed(t.dest.db, 'reminder_email_clicked');
    expect(click).toMatchObject({ user_id: user.id, properties: { reminder_type: 'daily' } });
  });

  it('redirects bad or forged links without tracking', async () => {
    const { user } = await signedInClient(t);
    const forged = signReminderLink({ userId: user.id, type: 'daily', issuedAt }, 'x'.repeat(40));
    await t.client().get(`/v1/r/${forged}`).expect(302);
    await t.client().get('/v1/r/garbage').expect(302);
    expect(eventsNamed(t.dest.db, 'reminder_email_clicked')).toHaveLength(0);
  });
});
