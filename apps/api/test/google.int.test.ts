import type { Response } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, GoogleSignInError } from '../src/modules/auth/auth.service';
import type { GoogleProfile } from '../src/modules/auth/google.strategy';
import { createTestApp, eventsNamed, signupBody, type TestApp } from './helpers';

let t: TestApp;
let auth: AuthService;
beforeAll(async () => {
  t = await createTestApp();
  auth = t.app.get(AuthService);
});
afterAll(() => t.close());
beforeEach(() => t.reset());

const profile = (over: Partial<GoogleProfile> = {}): GoogleProfile => ({
  googleId: 'g-123',
  email: 'gina@example.com',
  emailVerified: true,
  name: 'Gina',
  ...over,
});
const noRequest = { anonymousId: null, sessionId: null, gaClientId: null, gaSessionId: null };
const fakeRes = () => ({ cookie: vi.fn() }) as unknown as Response;
const cookie = (v: object) => encodeURIComponent(JSON.stringify(v));

describe('Google sign-in', () => {
  it('is reported as disabled and its routes 404 when not configured', async () => {
    await t.client().get('/v1/auth/providers').expect(200, { google: false });
    await t.client().get('/v1/auth/google').expect(404);
  });

  it('creates a new user with attribution and consent from first-party cookies', async () => {
    const res = fakeRes();
    const { user, isNew } = await auth.googleSignIn(
      profile(),
      {
        cookies: {
          hl_utm: cookie({ source: 'twitter', campaign: 'launch' }),
          hl_consent: cookie({ v: 1, analytics: true, marketing: false, updated_at: 'x' }),
        },
      },
      noRequest,
      res,
    );
    expect(isNew).toBe(true);
    expect(user).toMatchObject({
      email: 'gina@example.com',
      googleId: 'g-123',
      passwordHash: null,
      analyticsConsent: true,
    });
    expect(res.cookie).toHaveBeenCalledWith('hl_session', expect.any(String), expect.anything());
    expect(eventsNamed(t.dest.ga4, 'signup_completed')[0]?.properties).toEqual({
      method: 'google',
      first_touch_source: 'twitter',
      first_touch_campaign: 'launch',
      last_touch_source: 'twitter',
      last_touch_campaign: 'launch',
    });
  });

  it('logs an existing Google user back in', async () => {
    await auth.googleSignIn(profile(), { cookies: {} }, noRequest, fakeRes());
    const again = await auth.googleSignIn(profile(), { cookies: {} }, noRequest, fakeRes());
    expect(again.isNew).toBe(false);
    expect(t.dest.db.eventNames).toEqual(['signup_completed', 'login_completed']);
    expect(eventsNamed(t.dest.db, 'login_completed')[0]?.properties).toEqual({ method: 'google' });
  });

  it('links Google to an existing email account instead of duplicating it', async () => {
    await t
      .client()
      .post('/v1/auth/signup')
      .send(signupBody({ email: 'gina@example.com' }))
      .expect(201);
    const { user, isNew } = await auth.googleSignIn(
      profile(),
      { cookies: {} },
      noRequest,
      fakeRes(),
    );
    expect(isNew).toBe(false);
    expect(user.googleId).toBe('g-123');
    expect(user.passwordHash).not.toBeNull();
    expect(await t.prisma.user.count()).toBe(1);
  });

  it('refuses Google accounts without a verified email', async () => {
    await expect(
      auth.googleSignIn(profile({ emailVerified: false }), { cookies: {} }, noRequest, fakeRes()),
    ).rejects.toBeInstanceOf(GoogleSignInError);
    expect(await t.prisma.user.count()).toBe(0);
  });

  it('ignores malformed attribution cookies', async () => {
    const { user } = await auth.googleSignIn(
      profile(),
      { cookies: { hl_utm: '%%%not-json', hl_consent: 'garbage' } },
      noRequest,
      fakeRes(),
    );
    expect(user.firstTouchUtm).toBeNull();
    expect(user.analyticsConsent).toBe(false);
  });
});
