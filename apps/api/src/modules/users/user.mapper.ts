import type { MeResponse } from '@habitloop/contracts';
import type { User } from '@habitloop/db';

export const toPlan = (plan: User['plan']): 'free' | 'pro' => (plan === 'PRO' ? 'pro' : 'free');

export function toMe(user: User): MeResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    plan: toPlan(user.plan),
    timezone: user.timezone,
    analytics_consent: user.analyticsConsent,
    email_reminders: user.emailReminders,
    onboarded: user.onboardedAt !== null,
    goal: user.goal ? (user.goal.toLowerCase() as MeResponse['goal']) : null,
    created_at: user.createdAt.toISOString(),
  };
}
