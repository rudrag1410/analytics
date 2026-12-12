import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, signedInClient, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('GET /v1/admin/analytics', () => {
  it('is admin-only', async () => {
    const { agent } = await signedInClient(t);
    expect((await agent.get('/v1/admin/analytics').expect(403)).body.error.code).toBe('FORBIDDEN');
  });

  it('returns every report section', async () => {
    const { agent } = await signedInClient(t, { email: 'admin@example.com' });
    const { body } = await agent.get('/v1/admin/analytics?days=7').expect(200);
    expect(body.days).toBe(7);
    expect(body.funnel.map((s: { event: string }) => s.event)).toContain('plan_upgraded');
    expect(body.volume).toHaveLength(8);
    expect(body.reminders).toHaveLength(2);
    expect(body.reconciliation).toHaveLength(5);
    expect(Array.isArray(body.retention)).toBe(true);
  });
});

describe('GET /v1/admin/events', () => {
  it('is public and exposes no ids of people', async () => {
    await signedInClient(t);
    await t.prisma.analyticsEvent.create({
      data: {
        eventId: 'evt-public',
        name: 'page_viewed',
        properties: {},
        source: 'client',
        anonymousId: 'anon-1',
        sessionId: 'session-1',
        occurredAt: new Date(2026, 0, 1),
      },
    });
    const { body } = await t.client().get('/v1/admin/events').expect(200);
    for (const key of ['user_id', 'anonymous_id', 'session_id']) {
      expect(body.events[0]).not.toHaveProperty(key);
    }
  });

  it('returns the newest events, filtered and limited', async () => {
    const agent = t.client();
    await t.prisma.analyticsEvent.createMany({
      data: ['page_viewed', 'pricing_viewed', 'page_viewed'].map((name, i) => ({
        eventId: `evt-${i}`,
        name,
        properties: {},
        source: 'client',
        occurredAt: new Date(2026, 0, i + 1),
        receivedAt: new Date(2026, 0, i + 1),
      })),
    });
    const { body } = await agent.get('/v1/admin/events?name=page_viewed&limit=1').expect(200);
    expect(body.count).toBe(1);
    expect(body.totals).toEqual([
      { name: 'page_viewed', count: 2 },
      { name: 'pricing_viewed', count: 1 },
    ]);
    expect(body.events[0].event_id).toBe('evt-2');
    await agent.get('/v1/admin/events?limit=1000').expect(400);
  });
});
