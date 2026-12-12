import { describe, expect, it } from 'vitest';
import { REDACTED, sanitizeProperties, sanitizeUrl, scrubString } from './sanitize';
import { HABIT_ID } from './testing/fixtures';

describe('scrubString', () => {
  it('redacts emails', () => {
    expect(scrubString('contact jane.doe+x@example.co.uk now')).toBe(`contact ${REDACTED} now`);
  });

  it('redacts phone numbers in common formats', () => {
    for (const phone of ['+1 (415) 555-0132', '415-555-0132', '+44 20 7946 0958', '4155550132']) {
      expect(scrubString(`call ${phone}`), phone).toBe(`call ${REDACTED}`);
    }
  });

  it('leaves short numbers, prices and dates alone', () => {
    for (const s of ['Start free', '7 day streak', '$4.99/mo', '2026-12-11', 'step 3 of 3']) {
      expect(scrubString(s)).toBe(s);
    }
  });
});

describe('sanitizeUrl', () => {
  it('drops query strings and fragments', () => {
    expect(sanitizeUrl('/reset?token=abc&email=a@b.co#top')).toBe('/reset');
    expect(sanitizeUrl('https://google.com/search?q=me')).toBe('https://google.com/search');
  });

  it('replaces UUID segments with :id', () => {
    expect(sanitizeUrl(`/habits/${HABIT_ID}/edit`)).toBe('/habits/:id/edit');
  });
});

describe('sanitizeProperties', () => {
  it('keeps only allow-listed keys and drops undefined', () => {
    const out = sanitizeProperties({ a: 1, b: undefined, email: 'x@y.com' }, ['a', 'b']);
    expect(out).toEqual({ a: 1 });
  });

  it('truncates long strings, with a tighter limit for label', () => {
    const out = sanitizeProperties({ title: 'x'.repeat(500), label: 'y'.repeat(500) }, [
      'title',
      'label',
    ]);
    expect(out.title).toHaveLength(256);
    expect(out.label).toHaveLength(100);
  });

  it('never scrubs id values', () => {
    const out = sanitizeProperties({ habit_id: HABIT_ID, transaction_id: 'in_1234567890123' }, [
      'habit_id',
      'transaction_id',
    ]);
    expect(out).toEqual({ habit_id: HABIT_ID, transaction_id: 'in_1234567890123' });
  });

  it('scrubs PII hidden in free text', () => {
    const out = sanitizeProperties({ label: 'Email me at a@b.io' }, ['label']);
    expect(out.label).toBe(`Email me at ${REDACTED}`);
  });
});
