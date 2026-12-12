/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GA4_NAME_MAP } from './destinations/ga4.mapping';
import { catalog } from './events';
import { findDrift, parsePlan } from './plan-drift';

const plan = readFileSync(
  fileURLToPath(new URL('../../../docs/TRACKING_PLAN.md', import.meta.url)),
  'utf8',
);

describe('docs/TRACKING_PLAN.md vs events.ts', () => {
  it('parses every event, its summary row and its properties', () => {
    const parsed = parsePlan(plan);
    expect(parsed.events).toHaveLength(Object.keys(catalog).length);
    expect(parsed.summary).toHaveLength(Object.keys(catalog).length);
    const reminder = parsed.events.find((e) => e.name === 'reminder_email_clicked')!;
    expect(reminder.properties.get('habit_id')).toEqual({ required: false });
    expect(reminder.properties.get('reminder_type')).toEqual({ required: true });
  });

  it('has no drift', () => {
    expect(findDrift(plan, catalog, GA4_NAME_MAP)).toEqual([]);
  });
});

describe('findDrift detects', () => {
  const drift = (md: string, ga4: Record<string, string> = GA4_NAME_MAP) =>
    findDrift(md, catalog, ga4);

  it('an event missing from the plan', () => {
    const md = plan.replace('### `habit_archived`', '### habit archived (removed)');
    expect(drift(md)).toContain('"habit_archived" is in events.ts but has no section in the plan');
  });

  it('an event missing from the code', () => {
    const md = `${plan}\n### \`habit_shared\`\n`;
    expect(drift(md)).toContain('"habit_shared" is in the plan but not in events.ts');
  });

  it('a wrong source', () => {
    const md = plan.replace(/(\| `insights_viewed`\s*\|\s*)client/, '$1server');
    expect(drift(md).some((p) => p.startsWith('"insights_viewed": plan source'))).toBe(true);
  });

  it('a wrong destination column', () => {
    const md = plan.replace(/(\| `session_started`\s*\|[^|]*\|[^|]*\|)\s*\|/, '$1 ✓ |');
    expect(drift(md).some((p) => p.startsWith('"session_started": plan destinations'))).toBe(true);
  });

  it('a GA4 name mismatch', () => {
    const { login_completed: _, ...withoutLogin } = GA4_NAME_MAP;
    expect(drift(plan, withoutLogin)).toContain(
      '"login_completed": plan GA4 name login, GA4_NAME_MAP —',
    );
  });

  it('property and required-ness mismatches', () => {
    const md = plan
      .replace('| `row_count` ', '| `rows` ')
      .replace(/(\| `habit_id`\s*\|[^|]*\|\s*)–/, '$1✓');
    const problems = drift(md);
    expect(problems).toContain('"export_csv_requested.rows" is in the plan but not in the schema');
    expect(problems).toContain(
      '"export_csv_requested.row_count" is in the schema but not in the plan',
    );
    expect(problems).toContain(
      '"reminder_email_clicked.habit_id": plan says required, schema disagrees',
    );
  });
});
