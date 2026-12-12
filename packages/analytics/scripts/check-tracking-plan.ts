/// <reference types="node" />
/**
 * CI guard: fails when docs/TRACKING_PLAN.md and packages/analytics/src/events.ts disagree.
 * Run: pnpm check:tracking-plan
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GA4_NAME_MAP } from '../src/destinations/ga4.mapping';
import { catalog } from '../src/events';
import { findDrift } from '../src/plan-drift';

const planPath = fileURLToPath(new URL('../../../docs/TRACKING_PLAN.md', import.meta.url));
const problems = findDrift(readFileSync(planPath, 'utf8'), catalog, GA4_NAME_MAP);

if (problems.length > 0) {
  console.error(`Tracking plan drift (${problems.length}):`);
  for (const p of problems) console.error(`  - ${p}`);
  console.error('\nUpdate docs/TRACKING_PLAN.md and src/events.ts in the same change.');
  process.exit(1);
}
console.log(`Tracking plan and catalog agree (${Object.keys(catalog).length} events).`);
