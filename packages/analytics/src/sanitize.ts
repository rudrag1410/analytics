import { isUuid } from './identity';

/**
 * Last line of defence against PII (docs/ANALYTICS.md §7). Runs on every event after schema validation:
 * - only allow-listed keys survive (the event schema's keys);
 * - email-like and phone-like substrings are replaced with `[redacted]`;
 * - URLs lose query strings and fragments, and UUID path segments become `:id`;
 * - long strings are truncated.
 */

export const REDACTED = '[redacted]';
export const MAX_STRING_LENGTH = 256;
const MAX_LENGTH_BY_KEY: Record<string, number> = { label: 100 };
const URL_KEYS = new Set(['path', 'referrer']);

const EMAIL_RE = /[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.[a-z]{2,}/gi;
// A run of 9+ digits with optional separators, not glued to other word characters.
const PHONE_RE = /(?<![\w-])\+?\d[\d\s().-]{7,}\d(?![\w-])/g;
const UUID_IN_PATH_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export function scrubString(value: string): string {
  return value
    .replace(EMAIL_RE, REDACTED)
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, '').length >= 9 ? REDACTED : m));
}

/** Strip query string and fragment; normalise UUID segments so paths stay low-cardinality. */
export function sanitizeUrl(value: string): string {
  const withoutQuery = value.split(/[?#]/, 1)[0] ?? '';
  return withoutQuery.replace(UUID_IN_PATH_RE, ':id');
}

export function truncate(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

/** Returns the keys of `props` that are not in `allowed`. */
export function unknownKeys(props: object, allowed: readonly string[]): string[] {
  return Object.keys(props).filter((k) => !allowed.includes(k));
}

export function sanitizeProperties<T extends Record<string, unknown>>(
  props: T,
  allowed: readonly string[],
): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (!allowed.includes(key) || value === undefined) continue;
    out[key] = typeof value === 'string' ? sanitizeValue(key, value) : value;
  }
  return out as T;
}

function sanitizeValue(key: string, value: string): string {
  let v = value;
  if (URL_KEYS.has(key)) v = sanitizeUrl(v);
  // IDs are validated by their schemas; scrubbing them would corrupt them.
  if (!key.endsWith('_id') && !isUuid(v)) v = scrubString(v);
  return truncate(v, MAX_LENGTH_BY_KEY[key] ?? MAX_STRING_LENGTH);
}
