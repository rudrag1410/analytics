import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { parseConsent } from '@habitloop/analytics';
import {
  parseUtmCookie,
  UTM_FIRST_TOUCH_COOKIE,
  UTM_LAST_TOUCH_COOKIE,
  type LoginRequest,
  type SignupRequest,
  type UtmTouch,
} from '@habitloop/contracts';
import type { Prisma, User } from '@habitloop/db';
import type { Request, Response } from 'express';
import { ApiException } from '../../common/api-exception';
import { Clock } from '../../common/clock';
import type { RequestAnalytics } from '../../common/request-context';
import { ENV, type Env } from '../../config/env';
import { AnalyticsService } from '../analytics/analytics.service';
import { isUniqueViolation, PrismaService } from '../prisma/prisma.service';
import type { GoogleProfile } from './google.strategy';
import { hashPassword, verifyPassword } from './password';
import { SessionsService } from './sessions.service';

type Signup = SignupRequest & { analytics_consent: boolean };
type Method = 'email' | 'google';

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const touch = (t: UtmTouch | undefined) => (t && Object.keys(t).length > 0 ? t : undefined);

export class GoogleSignInError extends Error {}

@Injectable()
export class AuthService {
  /** Hash used when the email is unknown, so login timing does not reveal which emails exist. */
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly analytics: AnalyticsService,
    private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ---------------- Email + password ----------------

  async signup(input: Signup, request: RequestAnalytics, res: Response): Promise<User> {
    const first = touch(input.attribution?.first_touch);
    const last = touch(input.attribution?.last_touch) ?? first;
    const user = await this.createUser(
      {
        email: normalizeEmail(input.email),
        name: input.name ?? null,
        passwordHash: await hashPassword(input.password, this.env.SCRYPT_LOG_N),
        timezone: input.timezone ?? 'UTC',
        analyticsConsent: input.analytics_consent,
        gaClientId: request.gaClientId,
        firstTouchUtm: first,
        lastTouchUtm: last,
      },
      'email',
      { first, last },
      request,
    );
    await this.sessions.create(user.id, res);
    return user;
  }

  async login(input: LoginRequest, request: RequestAnalytics, res: Response): Promise<User> {
    const found = await this.prisma.db.user.findUnique({
      where: { email: normalizeEmail(input.email) },
    });
    const hash = found?.passwordHash ?? (await this.getDummyHash());
    const ok = await verifyPassword(input.password, hash);
    if (!found || !found.passwordHash || !ok) {
      throw new ApiException(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'Email or password is incorrect',
      );
    }
    const user = await this.recordLogin(
      found,
      'email',
      touch(input.attribution?.last_touch),
      request,
    );
    await this.sessions.create(user.id, res);
    return user;
  }

  // ---------------- Google ----------------

  /**
   * Sign in or sign up with a verified Google identity. Attribution and consent come from the
   * web app's first-party cookies, since the OAuth redirect cannot carry a request body.
   */
  async googleSignIn(
    profile: GoogleProfile,
    req: Pick<Request, 'cookies'>,
    request: RequestAnalytics,
    res: Response,
  ): Promise<{ user: User; isNew: boolean }> {
    if (!profile.email || !profile.emailVerified) {
      throw new GoogleSignInError('Google account has no verified email');
    }
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const first = parseUtmCookie(cookies[UTM_FIRST_TOUCH_COOKIE]);
    const last = parseUtmCookie(cookies[UTM_LAST_TOUCH_COOKIE]) ?? first;

    const existing =
      (await this.prisma.db.user.findUnique({ where: { googleId: profile.googleId } })) ??
      (await this.prisma.db.user.findUnique({ where: { email: profile.email } }));

    let user: User;
    let isNew = false;
    if (existing) {
      // Link Google to an existing email account (the email is verified by Google).
      const linked = existing.googleId
        ? existing
        : await this.prisma.db.user.update({
            where: { id: existing.id },
            data: { googleId: profile.googleId },
          });
      user = await this.recordLogin(linked, 'google', last, request);
    } else {
      user = await this.createUser(
        {
          email: profile.email,
          name: profile.name,
          googleId: profile.googleId,
          analyticsConsent: parseConsent(cookies.hl_consent)?.analytics ?? false,
          gaClientId: request.gaClientId,
          firstTouchUtm: first,
          lastTouchUtm: last,
        },
        'google',
        { first, last },
        request,
      );
      isNew = true;
    }
    await this.sessions.create(user.id, res);
    return { user, isNew };
  }

  // ---------------- Shared ----------------

  private async createUser(
    data: Omit<Prisma.UserCreateInput, 'createdAt'>,
    method: Method,
    utm: { first?: UtmTouch; last?: UtmTouch },
    request: RequestAnalytics,
  ): Promise<User> {
    let user: User;
    try {
      user = await this.prisma.db.user.create({ data: { ...data, createdAt: this.clock.now() } });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiException(HttpStatus.CONFLICT, 'EMAIL_TAKEN', 'An account already exists');
      }
      throw error;
    }

    const { first, last } = utm;
    const actor = { user, request };
    this.analytics.track(
      'signup_completed',
      {
        method,
        first_touch_source: first?.source,
        first_touch_medium: first?.medium,
        first_touch_campaign: first?.campaign,
        last_touch_source: last?.source,
        last_touch_campaign: last?.campaign,
      },
      actor,
    );
    this.analytics.identify(actor, {
      signup_date: user.createdAt.toISOString().slice(0, 10),
      signup_method: method,
      plan: 'free',
      first_touch_source: first?.source,
      first_touch_medium: first?.medium,
      first_touch_campaign: first?.campaign,
      last_touch_source: last?.source,
      last_touch_campaign: last?.campaign,
    });
    return user;
  }

  private async recordLogin(
    found: User,
    method: Method,
    last: UtmTouch | undefined,
    request: RequestAnalytics,
  ): Promise<User> {
    const user =
      last || request.gaClientId
        ? await this.prisma.db.user.update({
            where: { id: found.id },
            data: {
              ...(last && { lastTouchUtm: last }),
              ...(request.gaClientId && { gaClientId: request.gaClientId }),
            },
          })
        : found;
    const actor = { user, request };
    this.analytics.track('login_completed', { method }, actor);
    if (last) {
      this.analytics.identify(actor, {
        last_touch_source: last.source,
        last_touch_campaign: last.campaign,
      });
    }
    return user;
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= hashPassword('not-a-real-password', this.env.SCRYPT_LOG_N);
    return this.dummyHash;
  }
}
