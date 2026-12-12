import { API_PREFIX } from '@habitloop/contracts';
import {
  ANONYMOUS_ID_COOKIE,
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_DAYS,
  ConsoleDestination,
  DENIED_CONSENT,
  Tracker,
  classifySessionSource,
  createId,
  hasUtm,
  isUuid,
  parseConsent,
  parseGaClientId,
  parseGaSessionId,
  readUtmParams,
  resolveSession,
  serializeConsent,
  utmToTouch,
  type ConsentState,
  type Destination,
  type EventName,
  type EventProps,
  type Plan,
  type SessionState,
  type TrackContext,
  type UtmParams,
} from '@habitloop/analytics';
import { FirstPartyDestination, Ga4ClientDestination } from '@habitloop/analytics/browser';
import {
  ANALYTICS_HEADERS,
  parseUtmCookie,
  UTM_FIRST_TOUCH_COOKIE,
  UTM_LAST_TOUCH_COOKIE,
  type Attribution,
} from '@habitloop/contracts';
import { api, setRequestHeaderProvider } from '@/lib/api';
import { analyticsEnv } from './env';
import { cookieNames, deleteCookie, local, readCookie, session, writeCookie } from './storage';

export type ConsentAction = 'accept_all' | 'reject_all' | 'customize';

export interface ConsentSnapshot {
  /** False during SSR and hydration: render nothing consent-dependent until true. */
  ready: boolean;
  /** null until the visitor has chosen (show the banner; everything is denied meanwhile). */
  consent: ConsentState | null;
  preferencesOpen: boolean;
}

const SESSION_KEY = 'hl_sid';
const USER_KEY = 'hl_uid';
const ANONYMOUS_ID_DAYS = 365;
const UTM_DAYS = 30;
/** Safety net: the longest an event waits for its route's page_viewed. */
const HOLD_MAX_MS = 2000;

/**
 * The browser side of the tracking layer: owns consent, identity, sessions and UTM attribution,
 * and the single Tracker the UI talks to (through `track()` / `useTrack()`).
 *
 * Before analytics consent (docs/ANALYTICS.md §7): no vendor SDK is loaded and nothing analytics-related is
 * written to cookies or localStorage. The anonymous id and UTMs live in sessionStorage and are
 * promoted to first-party cookies when consent is granted (TRACKING_PLAN §6, §7).
 */
export class AnalyticsRuntime {
  private snapshot: ConsentSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly tracker: Tracker;
  private anonymousId: string;
  private userId: string | null;
  private plan: Plan | null = null;
  private identifiedAs: string | null = null;
  private sessionId: string | null = null;
  private lastPageView: EventProps<'page_viewed'> | null = null;
  private sessionsStarted = 0;
  /** How this page load arrived, captured before any client-side navigation. */
  private readonly entrySource = classifySessionSource({
    utm: readUtmParams(location.search),
    referrer: document.referrer,
    host: location.host,
  });
  private pagePath: string | null = null;
  private renderingPath: string | null = null;
  private heldForPage: (() => void)[] = [];
  private heldTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const consent = parseConsent(readCookie(CONSENT_COOKIE));
    this.snapshot = { ready: true, consent, preferencesOpen: false };
    this.anonymousId = this.loadAnonymousId();
    const storedUser = local.get(USER_KEY);
    this.userId = isUuid(storedUser) ? storedUser : null;

    const destinations: Destination[] = [];
    if (analyticsEnv.ga4MeasurementId) {
      destinations.push(
        new Ga4ClientDestination({
          measurementId: analyticsEnv.ga4MeasurementId,
          debug: analyticsEnv.debug,
        }),
      );
    }
    // First-party copy through our own API (docs/ANALYTICS.md §4). The Tracker only routes consented events
    // here, plus consent_updated, which is consent-exempt.
    destinations.push(new FirstPartyDestination({ endpoint: `${API_PREFIX}/analytics/events` }));
    if (analyticsEnv.debug) destinations.push(new ConsoleDestination());

    this.tracker = new Tracker({
      destinations,
      context: () => this.context(),
      consent: () => this.consent,
      enabled: analyticsEnv.enabled,
      // Never strict in the browser: track() must not throw into UI code (AGENTS rule 3).
      strict: false,
      onError: (error, info) => {
        const log = process.env.NODE_ENV === 'production' ? console.warn : console.error;
        log('[analytics]', info, error);
      },
    });
    if (this.consent.analytics) this.tracker.applyConsent(this.consent);
    setRequestHeaderProvider(() => this.requestHeaders());
  }

  // ---------------- Tracking ----------------

  track<E extends EventName>(name: E, props: EventProps<E>): void {
    try {
      // Components on a new route mount (and track their views) before the route's page_viewed
      // is sent: hold those events so every page reads page_viewed first in funnels and flows.
      const awaitingPageView = this.pagePath === null || this.renderingPath !== this.pagePath;
      if (name !== 'page_viewed' && name !== 'consent_updated' && awaitingPageView) {
        this.heldForPage.push(() => this.send(name, props));
        this.heldTimer ??= setTimeout(() => this.releaseHeld(), HOLD_MAX_MS);
        return;
      }
      this.send(name, props);
      if (name === 'page_viewed') {
        this.pagePath = (props as EventProps<'page_viewed'>).path;
        this.releaseHeld();
      }
    } catch (error) {
      console.error('[analytics]', error);
    }
  }

  /**
   * Called by PageViewTracker while it renders a route, i.e. before any effect of that commit can
   * track something, so the hold above never depends on when the URL or page_viewed update.
   */
  expectPage(path: string): void {
    this.renderingPath = path;
  }

  private send<E extends EventName>(name: E, props: EventProps<E>): void {
    if (this.consent.analytics) this.touchSession();
    if (name === 'page_viewed') {
      this.lastPageView = props as EventProps<'page_viewed'>;
    }
    this.tracker.track(name, props);
  }

  private releaseHeld(): void {
    if (this.heldTimer) clearTimeout(this.heldTimer);
    this.heldTimer = null;
    const held = this.heldForPage;
    this.heldForPage = [];
    for (const fn of held) fn();
  }

  /** After signup/login and on every signed-in page load. Vendors only see it with consent. */
  identify(user: { id: string; plan: Plan }): void {
    try {
      this.userId = user.id;
      this.plan = user.plan;
      local.set(USER_KEY, user.id);
      if (this.identifiedAs === user.id) return;
      this.identifiedAs = user.id;
      this.tracker.identify(user.id, { plan: user.plan });
    } catch (error) {
      console.error('[analytics]', error);
    }
  }

  /** Signed-in page load: identify, and push this device's consent choice to the account. */
  syncUser(user: { id: string; plan: Plan; analytics_consent: boolean }): void {
    this.identify(user);
    const choice = this.snapshot.consent;
    if (choice && choice.analytics !== user.analytics_consent) {
      api.updateMe({ analytics_consent: choice.analytics }).catch(() => {});
    }
  }

  /** Logout / account deletion: forget the user and start a new anonymous identity. */
  reset(): void {
    try {
      this.userId = null;
      this.plan = null;
      this.identifiedAs = null;
      local.remove(USER_KEY);
      this.anonymousId = createId();
      this.storeAnonymousId();
      this.tracker.reset();
    } catch (error) {
      console.error('[analytics]', error);
    }
  }

  // ---------------- Consent ----------------

  get consent(): ConsentState {
    return this.snapshot.consent ?? DENIED_CONSENT;
  }

  getSnapshot = (): ConsentSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  openPreferences(): void {
    this.update({ preferencesOpen: true });
  }

  closePreferences(): void {
    this.update({ preferencesOpen: false });
  }

  setConsent(next: ConsentState, action: ConsentAction): void {
    const prev = this.snapshot.consent;
    const granted = next.analytics && !prev?.analytics;
    const revoked = !next.analytics && prev?.analytics === true;
    writeCookie(CONSENT_COOKIE, serializeConsent(next), CONSENT_MAX_AGE_DAYS);
    this.update({ consent: next, preferencesOpen: false });

    this.tracker.applyConsent(next);
    if (next.analytics) this.promoteStorage();
    else this.clearAnalyticsStorage();

    // DB-only and consent-exempt: records every choice, including a refusal.
    this.track('consent_updated', {
      analytics: next.analytics,
      marketing: next.marketing,
      action: revoked ? 'revoke' : action,
    });

    if (granted) {
      // The page the visitor chose on was not tracked: record it now (it may carry the UTMs).
      if (this.lastPageView) this.send('page_viewed', this.lastPageView);
      if (this.userId) {
        this.identifiedAs = null;
        this.identify({ id: this.userId, plan: this.plan ?? 'free' });
      }
    }
    if (this.userId) api.updateMe({ analytics_consent: next.analytics }).catch(() => {});
  }

  // ---------------- Attribution ----------------

  /** Record a landing's UTMs: first touch is written once, last touch always (plan §6). */
  captureUtm(utm: UtmParams): void {
    if (!hasUtm(utm)) return;
    const value = encodeURIComponent(JSON.stringify(utmToTouch(utm)));
    if (this.consent.analytics) {
      if (!readCookie(UTM_FIRST_TOUCH_COOKIE)) writeCookie(UTM_FIRST_TOUCH_COOKIE, value, UTM_DAYS);
      writeCookie(UTM_LAST_TOUCH_COOKIE, value, UTM_DAYS);
    } else {
      if (!session.get(UTM_FIRST_TOUCH_COOKIE)) session.set(UTM_FIRST_TOUCH_COOKIE, value);
      session.set(UTM_LAST_TOUCH_COOKIE, value);
    }
  }

  /** For POST /auth/signup and /auth/login. */
  attribution(): Attribution | undefined {
    const read = (key: string) => parseUtmCookie(readCookie(key) ?? session.get(key) ?? undefined);
    const first = read(UTM_FIRST_TOUCH_COOKIE);
    const last = read(UTM_LAST_TOUCH_COOKIE);
    if (!first && !last) return undefined;
    return { ...(first && { first_touch: first }), ...(last && { last_touch: last }) };
  }

  // ---------------- Internals ----------------

  private update(patch: Partial<ConsentSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }

  private context(): TrackContext {
    const gaId = analyticsEnv.ga4MeasurementId;
    return {
      source: 'client',
      platform: 'web',
      appVersion: analyticsEnv.appVersion,
      env: analyticsEnv.appEnv,
      anonymousId: this.anonymousId,
      userId: this.userId,
      sessionId: this.consent.analytics ? this.sessionId : null,
      gaClientId: parseGaClientId(readCookie('_ga')),
      gaSessionId: gaId ? parseGaSessionId(readCookie(`_ga_${gaId.slice(2)}`)) : null,
      plan: this.plan,
    };
  }

  /** 30-minute inactivity sessions; the first event of a new one is `session_started`. */
  private touchSession(): void {
    let previous: SessionState | null;
    try {
      previous = JSON.parse(local.get(SESSION_KEY) ?? 'null') as SessionState | null;
    } catch {
      previous = null;
    }
    const { session: current, isNew } = resolveSession(previous, Date.now());
    local.set(SESSION_KEY, JSON.stringify(current));
    this.sessionId = current.id;
    if (!isNew) return;
    // The entry URL and referrer say where this page load came from. That explains the first
    // session it starts (also when consent is given later); a session that restarts after
    // inactivity in the same tab is `direct`.
    const source = this.sessionsStarted === 0 ? this.entrySource : 'direct';
    this.sessionsStarted += 1;
    this.tracker.track('session_started', { source, is_authenticated: this.userId !== null });
  }

  private loadAnonymousId(): string {
    const stored = readCookie(ANONYMOUS_ID_COOKIE) ?? session.get(ANONYMOUS_ID_COOKIE);
    const id = isUuid(stored) ? stored : createId();
    this.anonymousId = id;
    this.storeAnonymousId();
    return id;
  }

  private storeAnonymousId(): void {
    if (this.consent.analytics) {
      writeCookie(ANONYMOUS_ID_COOKIE, this.anonymousId, ANONYMOUS_ID_DAYS);
      session.remove(ANONYMOUS_ID_COOKIE);
    } else {
      session.set(ANONYMOUS_ID_COOKIE, this.anonymousId);
    }
  }

  /** On grant: move what was kept in sessionStorage into first-party cookies. */
  private promoteStorage(): void {
    this.storeAnonymousId();
    const first = session.get(UTM_FIRST_TOUCH_COOKIE);
    const last = session.get(UTM_LAST_TOUCH_COOKIE);
    if (first && !readCookie(UTM_FIRST_TOUCH_COOKIE)) {
      writeCookie(UTM_FIRST_TOUCH_COOKIE, first, UTM_DAYS);
    }
    if (last) writeCookie(UTM_LAST_TOUCH_COOKIE, last, UTM_DAYS);
    session.remove(UTM_FIRST_TOUCH_COOKIE);
    session.remove(UTM_LAST_TOUCH_COOKIE);
  }

  /** On refusal or revoke: remove analytics cookies and storage, start a fresh anonymous id. */
  private clearAnalyticsStorage(): void {
    for (const name of cookieNames()) {
      if (
        /^(_ga|_gid|_gat)/.test(name) ||
        name === UTM_FIRST_TOUCH_COOKIE ||
        name === UTM_LAST_TOUCH_COOKIE
      ) {
        deleteCookie(name);
      }
    }
    if (readCookie(ANONYMOUS_ID_COOKIE)) {
      deleteCookie(ANONYMOUS_ID_COOKIE);
      this.anonymousId = createId();
      this.storeAnonymousId();
    }
    local.remove(SESSION_KEY);
    this.sessionId = null;
  }

  private requestHeaders(): Record<string, string> {
    const ctx = this.context();
    const headers: Record<string, string> = { [ANALYTICS_HEADERS.anonymousId]: this.anonymousId };
    if (ctx.sessionId) headers[ANALYTICS_HEADERS.sessionId] = ctx.sessionId;
    if (ctx.gaClientId) headers[ANALYTICS_HEADERS.gaClientId] = ctx.gaClientId;
    if (ctx.gaSessionId) headers[ANALYTICS_HEADERS.gaSessionId] = ctx.gaSessionId;
    return headers;
  }
}

let runtime: AnalyticsRuntime | null = null;

/** The browser runtime (created on first use); null during SSR. */
export function getAnalytics(): AnalyticsRuntime | null {
  if (typeof window === 'undefined') return null;
  runtime ??= new AnalyticsRuntime();
  return runtime;
}

/** Fire-and-forget tracking for event handlers. Never throws. */
export function track<E extends EventName>(name: E, props: EventProps<E>): void {
  getAnalytics()?.track(name, props);
}
