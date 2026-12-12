import { describe, expect, it } from 'vitest';
import { REMINDER_LINK_MAX_AGE_S, signReminderLink, verifyReminderLink } from './tracked-links';

const SECRET = 'a-test-secret-that-is-long-enough-123';
const payload = {
  userId: '0b6c8f5e-3b1a-4c55-9d2e-6c1f0a7b9e01',
  habitId: '1c7d9f6e-4c2b-4d66-8e3f-7d2a1b8c0f12',
  type: 'daily' as const,
  issuedAt: 1_800_000_000,
};

describe('reminder links', () => {
  it('round-trips', () => {
    const token = signReminderLink(payload, SECRET);
    expect(verifyReminderLink(token, SECRET, payload.issuedAt + 60)).toEqual(payload);
  });

  it('rejects tampering, another secret, garbage and expiry', () => {
    const token = signReminderLink(payload, SECRET);
    const forged = signReminderLink({ ...payload, userId: 'someone-else' }, 'other').split('.')[0];
    const now = payload.issuedAt + 60;
    expect(verifyReminderLink(`${forged}.${token.split('.')[1]}`, SECRET, now)).toBeNull();
    expect(verifyReminderLink(token, 'another-secret-that-is-long-enough', now)).toBeNull();
    expect(verifyReminderLink('nonsense', SECRET, now)).toBeNull();
    expect(verifyReminderLink(`${token}.x`, SECRET, now)).toBeNull();
    expect(
      verifyReminderLink(token, SECRET, payload.issuedAt + REMINDER_LINK_MAX_AGE_S + 1),
    ).toBeNull();
  });
});
