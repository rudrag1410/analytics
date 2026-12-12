/**
 * Identity rules (docs/ANALYTICS.md §8). The only user identifier ever sent to vendors is the internal UUID.
 */

/** First-party cookie holding the app's anonymous id (joins anonymous and signed-in events). */
export const ANONYMOUS_ID_COOKIE = 'hl_aid';
/** App session ends after 30 minutes without activity. */
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createId(): string {
  return globalThis.crypto.randomUUID();
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** A valid `user_id` is an internal UUID. Emails, usernames and Stripe ids are rejected. */
export function isInternalUserId(value: unknown): value is string {
  return isUuid(value);
}

/**
 * GA4 `client_id` from the `_ga` cookie: `GA1.1.1234567890.1700000000` → `1234567890.1700000000`.
 */
export function parseGaClientId(cookieValue: string | null | undefined): string | null {
  if (!cookieValue) return null;
  const match = /^GA\d\.\d+\.(\d+\.\d+)$/.exec(cookieValue.trim());
  return match?.[1] ?? null;
}

/**
 * GA4 `session_id` from the `_ga_<MEASUREMENT_ID>` cookie. Supports both formats:
 * `GS1.1.1700000000.3.1.1700000100.0.0.0` and `GS2.1.s1700000000$o3$g1$t1700000100$j0$l0$h0`.
 */
export function parseGaSessionId(cookieValue: string | null | undefined): string | null {
  if (!cookieValue) return null;
  const value = cookieValue.trim();
  const gs2 = /^GS2\.\d+\.s(\d+)/.exec(value);
  if (gs2) return gs2[1] ?? null;
  const gs1 = /^GS1\.\d+\.(\d+)\./.exec(value);
  return gs1?.[1] ?? null;
}

export interface SessionState {
  id: string;
  lastActivityAt: number;
}

/** Continue the current session or start a new one after inactivity. */
export function resolveSession(
  previous: SessionState | null,
  now: number,
  timeoutMs: number = SESSION_TIMEOUT_MS,
): { session: SessionState; isNew: boolean } {
  if (previous && now - previous.lastActivityAt < timeoutMs) {
    return { session: { id: previous.id, lastActivityAt: now }, isNew: false };
  }
  return { session: { id: createId(), lastActivityAt: now }, isNew: true };
}
