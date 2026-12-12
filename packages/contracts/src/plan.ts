import { z } from 'zod';

/** What led to the upgrade (`plan_upgraded.trigger`). */
export const upgradeTriggerSchema = z.enum([
  'habit_limit',
  'insights_locked',
  'export_locked',
  'settings',
  'pricing_page',
]);
export type UpgradeTrigger = z.infer<typeof upgradeTriggerSchema>;

/** POST /v1/plan/upgrade. There is no payment: Pro is a free, instant upgrade. */
export const upgradeRequestSchema = z.object({ trigger: upgradeTriggerSchema }).strict();
export type UpgradeRequest = z.infer<typeof upgradeRequestSchema>;
