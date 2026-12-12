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
