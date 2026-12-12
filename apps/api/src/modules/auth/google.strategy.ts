import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, type Profile, type StrategyOptions } from 'passport-google-oauth20';
import type { Env } from '../../config/env';
import { CookieStateStore } from './oauth-state.store';

export interface GoogleProfile {
  googleId: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}

/** Registered only when GOOGLE_CLIENT_ID/SECRET are set (see AuthModule). */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(env: Env) {
    const options: StrategyOptions = {
      clientID: env.GOOGLE_CLIENT_ID!,
      clientSecret: env.GOOGLE_CLIENT_SECRET!,
      // The web app proxies /v1 to the API, so the callback lives on the web origin.
      callbackURL: `${env.WEB_ORIGIN}/v1/auth/google/callback`,
      scope: ['openid', 'email', 'profile'],
      store: new CookieStateStore(env.APP_ENV !== 'local') as unknown as StrategyOptions['store'],
    };
    super(options);
  }

  validate(_accessToken: string, _refreshToken: string, profile: Profile): GoogleProfile {
    const email = profile.emails?.[0];
    return {
      googleId: profile.id,
      email: email?.value?.toLowerCase() ?? null,
      emailVerified: email?.verified === true,
      name: profile.displayName || null,
    };
  }
}
