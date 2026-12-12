import { describe, expect, it } from 'vitest';
import { classifySessionSource, cleanReferrer, readUtmParams, utmToTouch } from './attribution';

describe('readUtmParams', () => {
  it('reads utm_* only, trims and drops empties', () => {
    expect(readUtmParams('?utm_source=%20news%20&utm_medium=&utm_campaign=launch&x=1')).toEqual({
      utm_source: 'news',
      utm_campaign: 'launch',
    });
  });
  it('caps values at 100 chars', () => {
    expect(readUtmParams(`utm_source=${'a'.repeat(300)}`).utm_source).toHaveLength(100);
  });
});

it('utmToTouch strips the utm_ prefix', () => {
  expect(utmToTouch({ utm_source: 'g', utm_term: 't' })).toEqual({ source: 'g', term: 't' });
});

it('cleanReferrer keeps origin + path', () => {
  expect(cleanReferrer('https://news.ycombinator.com/item?id=1#x')).toBe(
    'https://news.ycombinator.com/item',
  );
  expect(cleanReferrer('')).toBeNull();
  expect(cleanReferrer('not a url')).toBeNull();
});

describe('classifySessionSource', () => {
  const host = 'habitloop.test';
  it.each([
    [{ utm_medium: 'email', utm_campaign: 'reminder_daily' }, null, 'reminder_email'],
    [{ utm_source: 'newsletter' }, null, 'utm'],
    [{}, 'https://www.google.com/', 'referral'],
    [{}, 'https://habitloop.test/pricing', 'direct'],
    [{}, null, 'direct'],
  ] as const)('%o from %s → %s', (utm, referrer, expected) => {
    expect(classifySessionSource({ utm, referrer, host })).toBe(expected);
  });
});
