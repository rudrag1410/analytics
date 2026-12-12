import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, eventsNamed, signupBody, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => (t = await createTestApp()));
afterAll(() => t.close());
beforeEach(() => t.reset());

const ANON = '11111111-2222-4333-8444-555555555555';

describe('POST /v1/auth/signup', () => {
  it('creates the user, signs them in and returns /me', async () => {
    const agent = t.client();
    const res = await agent
      .post('/v1/auth/signup')
      .send(signupBody({ email: 'Jane@Example.com', name: 'Jane', timezone: 'Europe/Berlin' }))
      .expect(201);

    expect(res.body.user).toMatchObject({
      email: 'jane@example.com',
      name: 'Jane',
      plan: 'free',
      timezone: 'Europe/Berlin',
      analytics_consent: true,
      onboarded: false,
    });
    expect(res.headers['set-cookie']?.[0]).toMatch(/^hl_session=.+HttpOnly/);
    const me = await agent.get('/v1/me').expect(200);
    expect(me.body.id).toBe(res.body.user.id);

    const stored = await t.prisma.user.findUniqueOrThrow({ where: { id: me.body.id } });
    expect(stored.passwordHash).toMatch(/^scrypt\$/);
  });

  it('emits signup_completed server-side with attribution and browser identity', async () => {
    const res = await t
      .client()
      .post('/v1/auth/signup')
      .set('x-hl-anonymous-id', ANON)
      .set('x-hl-ga-client-id', '123.456')
      .send(
        signupBody({
          attribution: {
            first_touch: { source: 'newsletter', medium: 'email', campaign: 'dec' },
            last_touch: { source: 'google' },
          },
        }),
      )
      .expect(201);

    const [event] = eventsNamed(t.dest.ga4, 'signup_completed');
    expect(event).toMatchObject({
      source: 'server',
      platform: 'api',
      user_id: res.body.user.id,
      anonymous_id: ANON,
      ga_client_id: '123.456',
      plan: 'free',
      properties: {
        method: 'email',
        first_touch_source: 'newsletter',
        first_touch_medium: 'email',
        first_touch_campaign: 'dec',
        last_touch_source: 'google',
      },
    });
    expect(t.dest.ga4.records.find((r) => r.type === 'identify')).toMatchObject({
      userId: res.body.user.id,
      traits: { signup_method: 'email', plan: 'free', first_touch_source: 'newsletter' },
    });
    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: res.body.user.id } });
    expect(user.gaClientId).toBe('123.456');
    expect(user.firstTouchUtm).toEqual({ source: 'newsletter', medium: 'email', campaign: 'dec' });
  });

  it('never sends the email or name to any destination', async () => {
    await t
      .client()
      .post('/v1/auth/signup')
      .send(signupBody({ email: 'secret.person@example.com', name: 'Secret Person' }))
      .expect(201);
    const everything = JSON.stringify([t.dest.ga4.records, t.dest.ga4.records, t.dest.db.records]);
    expect(everything).not.toContain('secret.person');
    expect(everything).not.toContain('Secret Person');
  });

  it('without consent: vendors get nothing, the DB still records the business event', async () => {
    await t
      .client()
      .post('/v1/auth/signup')
      .send(signupBody({ analytics_consent: false }))
      .expect(201);
    expect(t.dest.ga4.records).toHaveLength(0);
    expect(t.dest.ga4.records).toHaveLength(0);
    expect(t.dest.db.eventNames).toEqual(['signup_completed']);
  });

  it('rejects a duplicate email (case-insensitive)', async () => {
    await t
      .client()
      .post('/v1/auth/signup')
      .send(signupBody({ email: 'dup@example.com' }));
    const res = await t
      .client()
      .post('/v1/auth/signup')
      .send(signupBody({ email: 'DUP@example.com' }))
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('validates input', async () => {
    const res = await t
      .client()
      .post('/v1/auth/signup')
      .send({ email: 'not-an-email', password: 'short', timezone: 'Mars/Base' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password', 'timezone']));
  });
});

describe('POST /v1/auth/login and logout', () => {
  it('logs in, emits login_completed, and logout revokes the session', async () => {
    const body = signupBody();
    await t.client().post('/v1/auth/signup').send(body).expect(201);
    t.dest.ga4.clear();

    const agent = t.client();
    await agent
      .post('/v1/auth/login')
      .send({ email: body.email.toUpperCase(), password: body.password })
      .expect(200);
    expect(t.dest.ga4.eventNames).toEqual(['login_completed']);
    await agent.get('/v1/me').expect(200);

    await agent.post('/v1/auth/logout').expect(204);
    await agent.get('/v1/me').expect(401);
    expect(await t.prisma.session.count()).toBe(1); // only the signup session remains
  });

  it('rejects a wrong password and an unknown email the same way', async () => {
    const body = signupBody();
    await t.client().post('/v1/auth/signup').send(body);
    for (const creds of [
      { email: body.email, password: 'wrong-password-123' },
      { email: 'nobody@example.com', password: 'wrong-password-123' },
    ]) {
      const res = await t.client().post('/v1/auth/login').send(creds).expect(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
  });

  it('rejects expired sessions', async () => {
    const agent = t.client();
    await agent.post('/v1/auth/signup').send(signupBody()).expect(201);
    t.clock.advanceDays(31);
    const res = await agent.get('/v1/me').expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('guarding', () => {
  it('requires a session for protected routes, not for health', async () => {
    await t.client().get('/v1/me').expect(401);
    await t.client().get('/v1/habits').expect(401);
    await t.client().get('/v1/health').expect(200, { status: 'ok' });
    await t.client().get('/v1/health/ready').expect(200);
  });
});
