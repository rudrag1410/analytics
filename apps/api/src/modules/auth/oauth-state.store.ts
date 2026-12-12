import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

export const OAUTH_STATE_COOKIE = 'hl_oauth_state';
const COOKIE_PATH = '/v1/auth/google';

type StoreCallback = (err: Error | null, state?: string) => void;
type VerifyCallback = (err: Error | null, ok: boolean, info?: { message: string }) => void;

/**
 * CSRF protection for the OAuth redirect without server sessions: the `state` sent to Google is
 * also kept in a short-lived HttpOnly cookie and must match on the callback.
 * passport-oauth2 chooses how to call a state store by the methods' arity: `store` (3 params) is
 * called as (req, meta, cb) and `verify` (4 params) as (req, state, meta, cb). Both also accept the
 * shorter forms.
 */
export class CookieStateStore {
  constructor(private readonly secure: boolean) {}

  store(req: Request, metaOrCb: unknown, maybeCb?: StoreCallback): void {
    const cb = (maybeCb ?? metaOrCb) as StoreCallback;
    const state = randomBytes(24).toString('base64url');
    req.res?.cookie(OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.secure,
      path: COOKIE_PATH,
      maxAge: 10 * 60 * 1000,
    });
    cb(null, state);
  }

  verify(req: Request, provided: string, metaOrCb: unknown, maybeCb?: VerifyCallback): void {
    const cb = (maybeCb ?? metaOrCb) as VerifyCallback;
    const expected: unknown = req.cookies?.[OAUTH_STATE_COOKIE];
    req.res?.clearCookie(OAUTH_STATE_COOKIE, { path: COOKIE_PATH });
    const ok =
      typeof expected === 'string' &&
      typeof provided === 'string' &&
      expected.length === provided.length &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
    cb(null, ok, ok ? undefined : { message: 'Invalid OAuth state' });
  }
}
