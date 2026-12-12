import { describe, expect, it } from 'vitest';
import { catalog, eventNames, isEventName } from './events';
import { validProps } from './testing/fixtures';

describe('event catalog', () => {
  it('stays within the event budget', () => {
    expect(eventNames.length).toBeLessThanOrEqual(40);
  });

  it.each(eventNames)('%s follows snake_case object_action naming', (name) => {
    expect(name).toMatch(/^[a-z]+(_[a-z]+)+$/);
  });

  it.each(eventNames)('%s accepts its documented example payload', (name) => {
    expect(catalog[name].schema.safeParse(validProps[name]).success).toBe(true);
  });

  it.each(eventNames)('%s uses snake_case property names', (name) => {
    for (const key of Object.keys(catalog[name].schema.shape)) {
      expect(key).toMatch(/^[a-z]+(_[a-z]+)*$/);
    }
  });

  it('rejects wrong types and enum values', () => {
    const bad = [
      ['habit_created', { ...validProps.habit_created, habit_id: 'not-a-uuid' }],
      ['habit_created', { ...validProps.habit_created, frequency: 'monthly' }],
      ['plan_upgraded', { ...validProps.plan_upgraded, trigger: 'checkout' }],
      ['plan_upgraded', { ...validProps.plan_upgraded, days_since_signup: -1 }],
      ['onboarding_step_viewed', { step: 4, step_name: 'pick_goal' }],
      [
        'streak_milestone_reached',
        { habit_id: validProps.habit_created.habit_id, streak_length: 5 },
      ],
      ['cta_clicked', { cta_id: 'x', location: 'sidebar', label: 'x' }],
    ] as const;
    for (const [name, props] of bad) {
      expect(catalog[name].schema.safeParse(props).success, name).toBe(false);
    }
  });

  it('rejects missing required properties', () => {
    expect(
      catalog.plan_upgraded.schema.safeParse({ from_plan: 'free', to_plan: 'pro' }).success,
    ).toBe(false);
  });

  it('keeps business-critical events server-side', () => {
    const serverOnly = [
      'signup_completed',
      'onboarding_completed',
      'habit_created',
      'checkin_completed',
      'plan_upgraded',
      'plan_downgraded',
    ] as const;
    for (const name of serverOnly) expect(catalog[name].source, name).toBe('server');
  });

  it('only consent_updated is consent-exempt, and it goes to the DB only', () => {
    const exempt = eventNames.filter((n) => 'consentExempt' in catalog[n]);
    expect(exempt).toEqual(['consent_updated']);
    expect(catalog.consent_updated.destinations).toEqual(['db']);
  });

  it('isEventName guards unknown names', () => {
    expect(isEventName('habit_created')).toBe(true);
    expect(isEventName('toString')).toBe(false);
    expect(isEventName('Habit Created')).toBe(false);
  });
});
