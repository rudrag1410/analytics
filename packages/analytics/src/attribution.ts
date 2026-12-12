/**
 * UTM + session-source helpers shared by the web app (and testable without a browser).
 * TRACKING_PLAN §4 (`page_viewed`, `session_started`) and §6.
 */

export const UTM_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
] as const;
export type UtmParam = (typeof UTM_PARAMS)[number];
export type UtmParams = Partial<Record<UtmParam, string>>;
/** A stored touch, as the API's `attribution.first_touch` / `last_touch` expect it. */
export type UtmTouchValue = Partial<
  Record<'source' | 'medium' | 'campaign' | 'content' | 'term', string>
>;

const MAX_UTM_LENGTH = 100;

/** `utm_*` from a query string; empty values are ignored and long ones cut. */
export function readUtmParams(search: URLSearchParams | string): UtmParams {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const out: UtmParams = {};
  for (const key of UTM_PARAMS) {
    const value = params.get(key)?.trim();
    if (value) out[key] = value.slice(0, MAX_UTM_LENGTH);
  }
  return out;
}

export function hasUtm(utm: UtmParams): boolean {
  return Object.keys(utm).length > 0;
}

export function utmToTouch(utm: UtmParams): UtmTouchValue {
  const touch: UtmTouchValue = {};
  for (const key of UTM_PARAMS) {
    const value = utm[key];
    if (value) touch[key.slice(4) as keyof UtmTouchValue] = value;
  }
  return touch;
}

/** Referrer reduced to origin + path (no query or fragment); null when absent or invalid. */
export function cleanReferrer(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

export type SessionSource = 'direct' | 'reminder_email' | 'utm' | 'referral';

/**
 * Why a session started. Reminder emails link with `utm_medium=email` and a `reminder*` campaign
 * (Phase 7); any other UTM counts as `utm`; an external referrer as `referral`.
 */
export function classifySessionSource(args: {
  utm: UtmParams;
  referrer: string | null | undefined;
  host: string;
}): SessionSource {
  const { utm, referrer, host } = args;
  if (utm.utm_medium === 'email' && utm.utm_campaign?.startsWith('reminder')) {
    return 'reminder_email';
  }
  if (hasUtm(utm)) return 'utm';
  if (referrer) {
    try {
      if (new URL(referrer).host !== host) return 'referral';
    } catch {
      // unparsable referrer: treat as direct
    }
  }
  return 'direct';
}
