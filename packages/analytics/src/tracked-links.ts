import { createHmac, timingSafeEqual } from 'node:crypto';

/** What a reminder email link carries. No PII: internal ids only. */
export interface ReminderLinkPayload {
  userId: string;
  habitId?: string;
  type: 'daily' | 'streak_at_risk';
  /** Seconds since epoch when the link was issued. */
  issuedAt: number;
}

/** Links stop being tracked after this (the redirect still works, untracked). */
export const REMINDER_LINK_MAX_AGE_S = 30 * 24 * 3600;

const b64 = (buf: Buffer) => buf.toString('base64url');
const sign = (body: string, secret: string) =>
  b64(createHmac('sha256', secret).update(body).digest()).slice(0, 32);

/** `<payload>.<hmac>`: tamper-proof, so a link cannot be forged to track as another user. */
export function signReminderLink(payload: ReminderLinkPayload, secret: string): string {
  const body = b64(
    Buffer.from(
      JSON.stringify({
        u: payload.userId,
        h: payload.habitId,
        t: payload.type,
        i: payload.issuedAt,
      }),
    ),
  );
  return `${body}.${sign(body, secret)}`;
}

/** Null when the token is malformed, tampered with or expired. */
export function verifyReminderLink(
  token: string,
  secret: string,
  nowS: number = Math.floor(Date.now() / 1000),
): ReminderLinkPayload | null {
  const [body, mac, extra] = token.split('.');
  if (!body || !mac || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const raw = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      u?: unknown;
      h?: unknown;
      t?: unknown;
      i?: unknown;
    };
    if (typeof raw.u !== 'string' || typeof raw.i !== 'number') return null;
    if (raw.t !== 'daily' && raw.t !== 'streak_at_risk') return null;
    if (nowS - raw.i > REMINDER_LINK_MAX_AGE_S || raw.i > nowS + 300) return null;
    return {
      userId: raw.u,
      habitId: typeof raw.h === 'string' ? raw.h : undefined,
      type: raw.t,
      issuedAt: raw.i,
    };
  } catch {
    return null;
  }
}
