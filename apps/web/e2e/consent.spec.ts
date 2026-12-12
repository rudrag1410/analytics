import { DENIED_CONSENT } from '@habitloop/analytics';
import { expect, test } from '@playwright/test';
import {
  collectAnalyticsWarnings,
  cookieMap,
  GA4_ID,
  gtagCalls,
  gtagEvents,
  interceptVendors,
  recordFirstParty,
  clientEvents,
} from './analytics';

const LANDING = '/?utm_source=newsletter&utm_medium=email&utm_campaign=launch';
// The first-party copy is batched and flushed every few seconds.
const BATCH_TIMEOUT = { timeout: 15_000 };

test('nothing reaches GA4 before consent; Accept all loads gtag and tracks the landing', async ({
  page,
  context,
}) => {
  const warnings = collectAnalyticsWarnings(page);
  const vendor = await interceptVendors(page);
  const firstParty = recordFirstParty(page);

  await page.goto(LANDING);
  const banner = page.getByRole('region', { name: 'Cookie consent' });
  await expect(banner).toBeVisible();
  // Browse a little before choosing: still nothing may leave the page.
  await page.locator('header').getByRole('link', { name: 'Pricing' }).click();
  await expect(page.getByRole('heading', { name: 'Simple pricing' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/utm_source=newsletter/);
  await page.waitForTimeout(1500);

  expect(vendor).toEqual([]);
  const before = await cookieMap(context);
  expect(Object.keys(before).filter((n) => /^(_ga|hl_aid|hl_utm)/.test(n))).toEqual([]);
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /^hl_sid/.test(k))),
  ).toEqual([]);
  expect(clientEvents(firstParty)).toEqual([]);
  // Consent Mode v2 defaults are queued (no network), nothing else.
  expect(await gtagCalls(page)).toEqual([
    [
      'consent',
      'default',
      expect.objectContaining({ analytics_storage: 'denied', ad_storage: 'denied' }),
    ],
  ]);

  await banner.getByRole('button', { name: 'Accept all' }).click();
  await expect(banner).toBeHidden();

  // gtag.js is fetched only now; the landing page view is recorded with its UTMs.
  await expect.poll(() => vendor.some((r) => r.url.includes(`/gtag/js?id=${GA4_ID}`))).toBe(true);
  const calls = await gtagCalls(page);
  expect(calls).toContainEqual([
    'consent',
    'update',
    expect.objectContaining({ analytics_storage: 'granted', ad_storage: 'granted' }),
  ]);
  expect(calls).toContainEqual([
    'config',
    GA4_ID,
    expect.objectContaining({ send_page_view: false, allow_google_signals: false }),
  ]);
  const pageViews = (await gtagEvents(page)).filter((e) => e.name === 'page_view');
  expect(pageViews).toHaveLength(1);
  expect(pageViews[0]!.params.page_location).toBe(
    'http://localhost:3000/?utm_source=newsletter&utm_medium=email&utm_campaign=launch',
  );

  // First-party cookies now exist: anonymous id, consent, first and last touch.
  const after = await cookieMap(context);
  expect(after.hl_aid).toMatch(/^[0-9a-f-]{36}$/);
  expect(JSON.parse(decodeURIComponent(after.hl_utm!))).toEqual({
    source: 'newsletter',
    medium: 'email',
    campaign: 'launch',
  });

  // Hero CTA → signup: cta_clicked and signup_started.
  await page.locator('[data-cta-id="hero_start_free"]').click();
  await expect(page).toHaveURL(/\/signup$/);

  await expect.poll(() => clientEvents(firstParty).length, BATCH_TIMEOUT).toBeGreaterThanOrEqual(5);
  const events = clientEvents(firstParty);
  expect(
    events.map((e) => e.event_name),
    JSON.stringify(events.map((e) => [e.event_name, e.timestamp])),
  ).toEqual(['session_started', 'page_viewed', 'cta_clicked', 'page_viewed', 'signup_started']);
  expect(events[0]!.properties).toMatchObject({ source: 'utm', is_authenticated: false });
  expect(events[1]!.properties).toMatchObject({
    path: '/',
    utm_source: 'newsletter',
    utm_campaign: 'launch',
  });
  expect(events[2]!.properties).toMatchObject({
    cta_id: 'hero_start_free',
    location: 'hero',
    label: 'Start free',
  });
  expect(events[3]!.properties).toMatchObject({ path: '/signup', title: 'Sign up · HabitLoop' });
  expect(events[4]!.properties).toMatchObject({ method: 'email' });
  // One device and one session: the app's anonymous id joins client and server events (docs/ANALYTICS.md §8).
  for (const e of events) {
    expect(e.anonymous_id).toBe(after.hl_aid);
    expect(e.event_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(e.session_id).toBe(events[0]!.session_id);
  }
  // consent_updated is first-party only: never sent to vendors.
  expect((await gtagEvents(page)).map((e) => e.name)).toEqual([
    'page_view',
    'cta_clicked',
    'page_view',
    'signup_started',
  ]);
  expect(warnings).toEqual([]);
});

test('Reject non-essential keeps vendors off across navigation and reloads', async ({
  page,
  context,
}) => {
  const vendor = await interceptVendors(page);
  await page.goto(LANDING);
  await page.getByRole('button', { name: 'Reject non-essential' }).click();
  await page.locator('[data-cta-id="navbar_start_free"]').click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.goto('/pricing');
  await expect(page.getByRole('region', { name: 'Cookie consent' })).toBeHidden();
  await page.locator('[data-cta-id="pricing_free"]').hover();
  await page.waitForTimeout(1500);

  expect(vendor).toEqual([]);
  const cookies = await cookieMap(context);
  expect(JSON.parse(decodeURIComponent(cookies.hl_consent!))).toMatchObject({ ...DENIED_CONSENT });
  expect(Object.keys(cookies).filter((n) => /^(_ga|hl_aid|hl_utm)/.test(n))).toEqual([]);
  // UTMs are kept for this tab only, for attribution at signup.
  expect(await page.evaluate(() => sessionStorage.getItem('hl_utm'))).toContain('newsletter');
});

test('revoking consent stops tracking and clears analytics storage', async ({ page, context }) => {
  await interceptVendors(page);
  const firstParty = recordFirstParty(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Accept all' }).click();
  await expect.poll(() => clientEvents(firstParty).length, BATCH_TIMEOUT).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Cookie settings' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cookie preferences' });
  const analyticsSwitch = dialog.getByRole('checkbox', { name: 'Analytics' });
  await expect(analyticsSwitch).toBeChecked();
  await dialog.locator('label', { has: page.getByRole('checkbox', { name: 'Analytics' }) }).click();
  await expect(analyticsSwitch).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Save preferences' }).click();
  await expect(dialog).toBeHidden();

  const eventsAtRevoke = (await gtagEvents(page)).length;
  await page.locator('header').getByRole('link', { name: 'Pricing' }).click();
  await expect(page.getByRole('heading', { name: 'Simple pricing' })).toBeVisible();
  await page.locator('[data-cta-id="navbar_start_free"]').click();
  await page.waitForTimeout(6000); // longer than the first-party batch interval

  expect((await gtagEvents(page)).length).toBe(eventsAtRevoke);
  expect(await gtagCalls(page)).toContainEqual([
    'consent',
    'update',
    expect.objectContaining({ analytics_storage: 'denied' }),
  ]);
  expect(clientEvents(firstParty).filter((e) => e.properties.path === '/pricing')).toEqual([]);
  expect(clientEvents(firstParty).filter((e) => e.event_name === 'cta_clicked')).toEqual([]);

  const cookies = await cookieMap(context);
  expect(Object.keys(cookies).filter((n) => /^(_ga|hl_aid|hl_utm)/.test(n))).toEqual([]);
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /^hl_sid/.test(k))),
  ).toEqual([]);
});

test('signup sends consent, attribution and identity; events after signup carry the user id', async ({
  page,
  context,
}) => {
  const warnings = collectAnalyticsWarnings(page);
  await interceptVendors(page);
  const firstParty = recordFirstParty(page);
  await page.goto('/?utm_source=producthunt&utm_campaign=launch_day');
  await page.getByRole('button', { name: 'Accept all' }).click();
  await page.locator('[data-cta-id="hero_start_free"]').click();

  await page.getByLabel('Email').fill(`e2e-track-${crypto.randomUUID()}@example.com`);
  await page.getByLabel('Password').fill('a-long-enough-password');
  const signupRequest = page.waitForRequest((r) => r.url().endsWith('/v1/auth/signup'));
  const signupResponse = page.waitForResponse((r) => r.url().endsWith('/v1/auth/signup'));
  await page.getByRole('button', { name: 'Create account' }).click();

  const req = await signupRequest;
  const { anonymous_id_cookie } = { anonymous_id_cookie: (await cookieMap(context)).hl_aid };
  expect(req.headers()['x-hl-anonymous-id']).toBe(anonymous_id_cookie);
  expect(req.headers()['x-hl-session-id']).toBeTruthy();
  expect(req.postDataJSON()).toMatchObject({
    analytics_consent: true,
    attribution: {
      first_touch: { source: 'producthunt', campaign: 'launch_day' },
      last_touch: { source: 'producthunt', campaign: 'launch_day' },
    },
  });
  const res = await signupResponse;
  const body = (await res.json()) as { user?: unknown; error?: unknown };
  expect(res.status(), JSON.stringify(body)).toBe(201);
  const { user } = body as {
    user: { id: string; analytics_consent: boolean };
  };
  expect(user.analytics_consent).toBe(true);

  await expect(page.getByText('Step 1 of 3')).toBeVisible();
  await page.getByText('Health', { exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();

  expect(await gtagCalls(page)).toContainEqual(['set', { user_id: user.id }]);
  await expect
    .poll(
      () =>
        clientEvents(firstParty)
          .filter((e) => e.event_name.startsWith('onboarding_step'))
          .map((e) => [e.event_name, e.properties.step]),
      BATCH_TIMEOUT,
    )
    .toEqual([
      ['onboarding_step_viewed', 1],
      ['onboarding_step_completed', 1],
      ['onboarding_step_viewed', 2],
    ]);
  const events = clientEvents(firstParty);
  const submitted = events.find((e) => e.event_name === 'signup_submitted');
  expect(submitted?.properties).toMatchObject({ method: 'email' });
  expect(submitted?.user_id).toBeNull();
  const step = events.find((e) => e.event_name === 'onboarding_step_completed')!;
  expect(step.properties).toMatchObject({ step_name: 'pick_goal' });
  expect(step.user_id).toBe(user.id);
  expect(step.properties.duration_ms).toEqual(expect.any(Number));
  // Server-side events never come from the browser.
  expect(events.map((e) => e.event_name)).not.toContain('signup_completed');
  expect(warnings).toEqual([]);
});
