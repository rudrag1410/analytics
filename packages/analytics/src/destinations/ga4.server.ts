import { createHash } from 'node:crypto';
import { PermanentDeliveryError } from '../queue';
import type { Destination, Envelope } from '../types';
import { GA4_MAX_PARAMS, toGa4Event, type Ga4ParamValue } from './ga4.mapping';

export interface Ga4MeasurementProtocolOptions {
  measurementId: string;
  apiSecret: string;
  /** Default https://www.google-analytics.com (use https://region1.google-analytics.com for EU). */
  endpoint?: string;
  /** Send to /debug/mp/collect first and fail permanently on validation messages (dev). */
  validate?: boolean;
  /** Site origin for page_location. */
  origin?: string;
  fetch?: typeof fetch;
}

/**
 * When the browser never gave us a GA client id (no consent at the time, blocker), derive a stable
 * pseudo one from the user id so GA4 MP accepts the event; GA4's User-ID still joins it to the user.
 */
export function pseudoClientId(userId: string): string {
  const h = createHash('sha256').update(`habitloop:${userId}`).digest();
  return `${h.readUInt32BE(0) >>> 1}.${h.readUInt32BE(4) >>> 1}`;
}

export interface Ga4MpPayload {
  client_id: string;
  user_id?: string;
  timestamp_micros: number;
  non_personalized_ads: boolean;
  events: { name: string; params: Record<string, Ga4ParamValue> }[];
}

export function toGa4MpPayload(e: Envelope, origin?: string): Ga4MpPayload {
  const clientId = e.ga_client_id ?? (e.user_id ? pseudoClientId(e.user_id) : null);
  if (!clientId) throw new PermanentDeliveryError('GA4 MP needs a client_id or a user_id');
  const event = toGa4Event(e, { origin });
  // session_id joins the browser session; engagement_time_msec makes the event count as active.
  const params: Record<string, Ga4ParamValue> = {
    ...(e.ga_session_id && { session_id: e.ga_session_id }),
    engagement_time_msec: 1,
    ...event.params,
  };
  return {
    client_id: clientId,
    ...(e.user_id && { user_id: e.user_id }),
    timestamp_micros: Date.parse(e.timestamp) * 1000,
    non_personalized_ads: true,
    events: [
      {
        name: event.name,
        params: Object.fromEntries(Object.entries(params).slice(0, GA4_MAX_PARAMS)),
      },
    ],
  };
}

/** GA4 Measurement Protocol (server events). Plain HTTPS: Google has no Node SDK for it. */
export class Ga4MeasurementProtocolDestination implements Destination {
  readonly name = 'ga4-mp';
  readonly kind = 'ga4' as const;
  private readonly fetch: typeof fetch;
  private readonly endpoint: string;

  constructor(private readonly options: Ga4MeasurementProtocolOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
    this.endpoint = options.endpoint ?? 'https://www.google-analytics.com';
  }

  async handle(envelope: Envelope): Promise<void> {
    const body = JSON.stringify(toGa4MpPayload(envelope, this.options.origin));
    if (this.options.validate) {
      const res = await this.post('/debug/mp/collect', body);
      const result = (await res.json()) as { validationMessages?: { description: string }[] };
      const messages = result.validationMessages ?? [];
      if (messages.length > 0) {
        throw new PermanentDeliveryError(
          `GA4 validation: ${messages.map((m) => m.description).join('; ')}`,
        );
      }
    }
    await this.post('/mp/collect', body);
  }

  private async post(path: string, body: string): Promise<Response> {
    const { measurementId, apiSecret } = this.options;
    const url = `${this.endpoint}${path}?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`;
    const res = await this.fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return res;
    const message = `GA4 MP ${path} responded ${res.status}`;
    // Rate limits and server errors are worth retrying; other 4xx will fail the same way again.
    if (res.status === 429 || res.status >= 500) throw new Error(message);
    throw new PermanentDeliveryError(message);
  }
}
