import { GOOGLE_CONSENT_DEFAULTS, toGoogleConsentMode, type ConsentState } from '../consent';
import type { Destination, Envelope, UserTraits } from '../types';
import { toGa4Event, toGa4UserProperties } from './ga4.mapping';

/** The browser globals gtag uses. Injectable so the adapter is testable without a DOM. */
export interface GtagWindow {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [disableFlag: `ga-disable-${string}`]: boolean | undefined;
}

export interface Ga4ClientOptions {
  measurementId: string;
  /** Site origin for `page_location` (defaults to `location.origin`). */
  origin?: string;
  /** GA4 DebugView (`debug_mode`). */
  debug?: boolean;
  window?: GtagWindow;
  /** Loads gtag.js. Defaults to appending an async <script>. */
  loadScript?: (src: string) => void;
}

export const GTAG_SCRIPT_ORIGIN = 'https://www.googletagmanager.com';

function appendScript(src: string): void {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

/**
 * GA4 in the browser via gtag.js (no GTM: events live in code and tests).
 *
 * Consent Mode v2 defaults (all denied) are queued at construction, which makes no network request.
 * gtag.js itself is only fetched once analytics consent is granted (docs/ANALYTICS.md §7); events are
 * only handed to this destination by the Tracker when consent allows it.
 */
export class Ga4ClientDestination implements Destination {
  readonly name = 'ga4';
  readonly kind = 'ga4' as const;
  private loaded = false;
  private readonly win: GtagWindow;
  private readonly gtag: (...args: unknown[]) => void;

  constructor(private readonly options: Ga4ClientOptions) {
    this.win = options.window ?? (window as unknown as GtagWindow);
    const win = this.win;
    win.dataLayer ??= [];
    // gtag.js only understands Arguments objects in the dataLayer, not arrays.
    win.gtag ??= function gtag() {
      // eslint-disable-next-line prefer-rest-params
      win.dataLayer!.push(arguments);
    };
    this.gtag = win.gtag;
    this.gtag('consent', 'default', { ...GOOGLE_CONSENT_DEFAULTS, wait_for_update: 500 });
  }

  consentChanged(consent: ConsentState): void {
    const id = this.options.measurementId;
    this.gtag('consent', 'update', toGoogleConsentMode(consent));
    this.win[`ga-disable-${id}`] = !consent.analytics;
    if (!consent.analytics || this.loaded) return;
    this.loaded = true;
    this.gtag('js', new Date());
    this.gtag('config', id, {
      send_page_view: false, // page_viewed is the only page view (TRACKING_PLAN §4)
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...(this.options.debug && { debug_mode: true }),
    });
    (this.options.loadScript ?? appendScript)(
      `${GTAG_SCRIPT_ORIGIN}/gtag/js?id=${encodeURIComponent(id)}`,
    );
  }

  handle(envelope: Envelope): void {
    const origin = this.options.origin ?? globalThis.location?.origin;
    const event = toGa4Event(envelope, { origin });
    this.gtag('event', event.name, { ...event.params, send_to: this.options.measurementId });
  }

  identify(userId: string, traits: UserTraits): void {
    this.gtag('set', { user_id: userId });
    const props = toGa4UserProperties(traits);
    if (Object.keys(props).length > 0) this.gtag('set', 'user_properties', props);
  }

  reset(): void {
    this.gtag('set', { user_id: null });
  }
}
