import { CONSENT_COOKIE, serializeConsent, type ConsentState } from '@habitloop/analytics';
import type { BrowserContext, Page, Request } from '@playwright/test';

/** Must match the NEXT_PUBLIC_* values the e2e build uses (root `pnpm test:e2e`). */
export const GA4_ID = 'G-E2ETEST01';

const VENDOR = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com/;

export interface VendorRequest {
  url: string;
  host: string;
  body: string | null;
}

/**
 * Intercept every GA4 request: nothing leaves the machine, gtag.js is replaced by an
 * empty script (gtag calls stay in window.dataLayer, which tests read), and each request is logged.
 */
export async function interceptVendors(page: Page): Promise<VendorRequest[]> {
  const log: VendorRequest[] = [];
  await page.route(VENDOR, async (route, request: Request) => {
    const url = new URL(request.url());
    log.push({ url: request.url(), host: url.host, body: request.postData() });
    if (url.host.includes('googletagmanager')) {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":1}' });
  });
  return log;
}

export interface ClientEvent {
  event_id: string;
  event_name: string;
  timestamp: string;
  anonymous_id: string | null;
  user_id: string | null;
  session_id: string | null;
  properties: Record<string, unknown>;
}

/**
 * Record the browser's first-party batches (`POST /v1/analytics/events`, fetch or sendBeacon).
 * Read the result with `clientEvents()`.
 */
export function recordFirstParty(page: Page): ClientEvent[] {
  const log: ClientEvent[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'POST' || new URL(r.url()).pathname !== '/v1/analytics/events') return;
    const body = r.postData();
    if (body) log.push(...(JSON.parse(body) as { events: ClientEvent[] }).events);
  });
  return log;
}

/** Recorded client events in time order, without consent_updated (sent whatever the consent). */
export function clientEvents(log: ClientEvent[]): ClientEvent[] {
  return log
    .filter((e) => e.event_name !== 'consent_updated')
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Date.parse(a.e.timestamp) - Date.parse(b.e.timestamp) || a.i - b.i)
    .map(({ e }) => e);
}

/** gtag() calls so far, as arrays: ['event', 'page_view', {...}], ['consent', 'update', {...}]. */
export function gtagCalls(page: Page): Promise<unknown[][]> {
  return page.evaluate(() =>
    ((window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map((a) =>
      JSON.parse(JSON.stringify(Array.from(a))),
    ),
  );
}

export async function gtagEvents(
  page: Page,
): Promise<{ name: string; params: Record<string, unknown> }[]> {
  return (await gtagCalls(page))
    .filter((c) => c[0] === 'event')
    .map((c) => ({ name: c[1] as string, params: c[2] as Record<string, unknown> }));
}

export async function setConsentCookie(context: BrowserContext, consent: ConsentState) {
  await context.addCookies([
    { name: CONSENT_COOKIE, value: serializeConsent(consent), url: 'http://localhost:3000' },
  ]);
}

export async function cookieMap(context: BrowserContext): Promise<Record<string, string>> {
  return Object.fromEntries((await context.cookies()).map((c) => [c.name, c.value]));
}

/** Analytics validation problems are logged with this prefix (track() never throws). */
export function collectAnalyticsWarnings(page: Page): string[] {
  const warnings: string[] = [];
  page.on('console', (msg) => {
    if (msg.text().includes('[analytics]')) warnings.push(msg.text());
  });
  return warnings;
}
