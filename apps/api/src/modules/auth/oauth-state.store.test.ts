import type { Request } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { CookieStateStore, OAUTH_STATE_COOKIE } from './oauth-state.store';

function fakeReq(cookies: Record<string, string> = {}) {
  const res = { cookie: vi.fn(), clearCookie: vi.fn() };
  return { req: { cookies, res } as unknown as Request, res };
}

describe('CookieStateStore', () => {
  const store = new CookieStateStore(false);

  it('has the arities passport-oauth2 dispatches on', () => {
    expect(store.store.length).toBe(3);
    expect(store.verify.length).toBe(4);
  });

  it('stores a random state in an HttpOnly cookie', () => {
    const { req, res } = fakeReq();
    const cb = vi.fn();
    store.store(req, {}, cb);
    const state = cb.mock.calls[0]![1] as string;
    expect(state).toMatch(/^[\w-]{32}$/);
    expect(res.cookie).toHaveBeenCalledWith(
      OAUTH_STATE_COOKIE,
      state,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax' }),
    );
  });

  it('verifies a matching state and clears the cookie', () => {
    const { req, res } = fakeReq({ [OAUTH_STATE_COOKIE]: 'abc123' });
    const cb = vi.fn();
    store.verify(req, 'abc123', {}, cb);
    expect(cb).toHaveBeenCalledWith(null, true, undefined);
    expect(res.clearCookie).toHaveBeenCalled();
  });

  it('rejects a missing or different state (CSRF)', () => {
    const cases: Record<string, string>[] = [{}, { [OAUTH_STATE_COOKIE]: 'other1' }];
    for (const cookies of cases) {
      const cb = vi.fn();
      store.verify(fakeReq(cookies).req, 'abc123', cb);
      expect(cb.mock.calls[0]![1]).toBe(false);
    }
  });
});
