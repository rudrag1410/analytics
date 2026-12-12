import { describe, expect, it } from 'vitest';
import {
  createId,
  isInternalUserId,
  parseGaClientId,
  parseGaSessionId,
  resolveSession,
  SESSION_TIMEOUT_MS,
} from './identity';
import { USER_ID } from './testing/fixtures';

describe('ids', () => {
  it('creates UUIDs accepted as user ids', () => {
    expect(isInternalUserId(createId())).toBe(true);
    expect(createId()).not.toBe(createId());
  });

  it('rejects emails and other identifiers as user ids', () => {
    expect(isInternalUserId(USER_ID)).toBe(true);
    for (const v of ['jane@example.com', 'cus_123', '', null, 42]) {
      expect(isInternalUserId(v)).toBe(false);
    }
  });
});

describe('GA4 cookies', () => {
  it('parses client_id from _ga', () => {
    expect(parseGaClientId('GA1.1.1234567890.1700000000')).toBe('1234567890.1700000000');
    expect(parseGaClientId('GA1.2.987.654')).toBe('987.654');
    expect(parseGaClientId('nonsense')).toBeNull();
    expect(parseGaClientId(undefined)).toBeNull();
  });

  it('parses session_id from GS1 and GS2 _ga_<ID> cookies', () => {
    expect(parseGaSessionId('GS1.1.1700000000.3.1.1700000100.0.0.0')).toBe('1700000000');
    expect(parseGaSessionId('GS2.1.s1700000000$o3$g1$t1700000100$j0$l0$h0')).toBe('1700000000');
    expect(parseGaSessionId('GS9.x')).toBeNull();
  });
});

describe('resolveSession', () => {
  it('starts a session when there is none', () => {
    const { session, isNew } = resolveSession(null, 1000);
    expect(isNew).toBe(true);
    expect(session.lastActivityAt).toBe(1000);
  });

  it('continues within the timeout and rotates after it', () => {
    const first = resolveSession(null, 0).session;
    const cont = resolveSession(first, SESSION_TIMEOUT_MS - 1);
    expect(cont.isNew).toBe(false);
    expect(cont.session.id).toBe(first.id);

    const next = resolveSession(cont.session, cont.session.lastActivityAt + SESSION_TIMEOUT_MS);
    expect(next.isNew).toBe(true);
    expect(next.session.id).not.toBe(first.id);
  });
});
