import { describe, expect, it } from 'vitest';
import { buildEnvelope } from '../envelope';
import type { EventName, EventProperties } from '../events';
import { clientContext, serverContext } from '../testing/fixtures';
import { ga4EventName, toGa4Event } from './ga4.mapping';

const env = <E extends EventName>(name: E, props: EventProperties<E>, server = false) =>
  buildEnvelope(name, props, server ? serverContext : clientContext);

describe('GA4 mapping', () => {
  it('renames to GA4 recommended events and leaves the rest alone', () => {
    expect(ga4EventName('signup_completed')).toBe('sign_up');
    expect(ga4EventName('login_completed')).toBe('login');
    expect(ga4EventName('plan_upgraded')).toBe('plan_upgraded');
    expect(ga4EventName('habit_created')).toBe('habit_created');
  });

  it('rebuilds page_location with UTMs so GA4 attributes the campaign', () => {
    const e = toGa4Event(
      env('page_viewed', {
        path: '/pricing',
        title: 'Pricing',
        utm_source: 'newsletter',
        utm_campaign: 'dec',
      }),
      { origin: 'https://habitloop.app' },
    );
    expect(e).toEqual({
      name: 'page_view',
      params: {
        page_location: 'https://habitloop.app/pricing?utm_source=newsletter&utm_campaign=dec',
        page_title: 'Pricing',
      },
    });
  });

  it('clamps string params to 100 characters', () => {
    const e = toGa4Event(
      env('cta_clicked', { cta_id: 'x'.repeat(150), location: 'hero', label: 'a' }),
    );
    expect((e.params.cta_id as string).length).toBe(100);
  });
});
