import type { EventName } from '../events';
import type { Envelope } from '../types';

/**
 * Internal event name → GA4 recommended event name. The ONLY place GA4 names appear.
 * Events not listed keep their internal name. Must match the plan's "GA4 name" column.
 */
export const GA4_NAME_MAP = {
  page_viewed: 'page_view',
  pricing_viewed: 'view_item_list',
  signup_completed: 'sign_up',
  login_completed: 'login',
  friend_invited: 'share',
} as const satisfies Partial<Record<EventName, string>>;

/** GA4 limits: event params values ≤ 100 chars, ≤ 25 params per event. */
export const GA4_MAX_PARAM_LENGTH = 100;
export const GA4_MAX_PARAMS = 25;

export type Ga4ParamValue = string | number | boolean;
export interface Ga4Event {
  name: string;
  params: Record<string, Ga4ParamValue>;
}

export interface Ga4MappingOptions {
  /** Site origin used to rebuild `page_location`, e.g. https://habitloop.app */
  origin?: string;
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

export function ga4EventName(name: EventName): string {
  return (GA4_NAME_MAP as Partial<Record<EventName, string>>)[name] ?? name;
}

/** Shape an envelope into a GA4 event (used by both gtag and Measurement Protocol adapters). */
export function toGa4Event(envelope: Envelope, options: Ga4MappingOptions = {}): Ga4Event {
  const props = envelope.properties as Record<string, unknown>;
  let params: Record<string, unknown>;

  switch (envelope.event_name) {
    case 'page_viewed': {
      // Re-attach UTMs to page_location: GA4 derives campaign attribution from it.
      const query = new URLSearchParams();
      for (const k of UTM_KEYS) if (typeof props[k] === 'string') query.set(k, props[k]);
      const qs = query.toString();
      params = {
        page_location: `${options.origin ?? ''}${String(props.path)}${qs ? `?${qs}` : ''}`,
        page_title: props.title,
        page_referrer: props.referrer,
      };
      break;
    }
    case 'pricing_viewed':
      params = { item_list_name: 'pricing', ...props };
      break;
    case 'friend_invited':
      params = { method: props.invite_channel, content_type: 'invite' };
      break;
    default:
      params = { ...props };
  }

  return { name: ga4EventName(envelope.event_name), params: clampParams(params) };
}

function clampParams(params: Record<string, unknown>): Record<string, Ga4ParamValue> {
  const out: Record<string, Ga4ParamValue> = {};
  for (const [key, value] of Object.entries(params)) {
    if (Object.keys(out).length >= GA4_MAX_PARAMS) break;
    if (value === undefined || value === null) continue;
    if (typeof value === 'string') {
      // page_location may legitimately exceed 100 chars (GA4 allows 1000 for it).
      out[key] =
        key === 'page_location' ? value.slice(0, 1000) : value.slice(0, GA4_MAX_PARAM_LENGTH);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return out;
}

/** User properties sent to GA4 (TRACKING_PLAN §5, GA4 column). The rest are validated but not sent anywhere today. */
export const GA4_USER_PROPERTIES = [
  'signup_date',
  'plan',
  'first_touch_source',
  'first_touch_campaign',
  'onboarding_completed',
] as const;

export function toGa4UserProperties(
  traits: Record<string, unknown>,
): Record<string, Ga4ParamValue> {
  const out: Record<string, Ga4ParamValue> = {};
  for (const k of GA4_USER_PROPERTIES) {
    const v = traits[k];
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}
