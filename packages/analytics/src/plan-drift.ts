import type { EventDefinition, VendorKind } from './events';

/**
 * Compares docs/TRACKING_PLAN.md with the event catalog. Pure (takes the markdown as a string)
 * so it can run in tests and in the CI script alike.
 *
 * Checked: event names (headings and summary table), source, destinations, GA4 name, and each
 * event's property names and required-ness.
 */

export interface PlanEvent {
  name: string;
  properties: Map<string, { required: boolean }>;
}

export interface PlanSummaryRow {
  name: string;
  source: string;
  ga4Name: string | null;
  destinations: Set<VendorKind>;
}

export interface ParsedPlan {
  events: PlanEvent[];
  summary: PlanSummaryRow[];
}

const EVENT_HEADING_RE = /^### `([a-z0-9_]+)`\s*$/;
const BACKTICK_RE = /`([a-z0-9_]+)`/;

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export function parsePlan(markdown: string): ParsedPlan {
  const events: PlanEvent[] = [];
  const summary: PlanSummaryRow[] = [];
  let section = '';
  let current: PlanEvent | null = null;

  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) {
      section = line;
      current = null;
      continue;
    }
    const heading = EVENT_HEADING_RE.exec(line);
    if (heading) {
      current = { name: heading[1]!, properties: new Map() };
      events.push(current);
      continue;
    }
    if (line.startsWith('#')) {
      current = null;
      continue;
    }
    if (!line.trim().startsWith('|')) continue;
    const row = cells(line);

    if (current && row.length >= 3) {
      const prop = BACKTICK_RE.exec(row[0]!);
      if (prop) current.properties.set(prop[1]!, { required: row[2] === '✓' });
      continue;
    }

    if (/event catalog/i.test(section) && row.length >= 6) {
      const name = BACKTICK_RE.exec(row[1]!);
      if (!name) continue;
      const ga4 = BACKTICK_RE.exec(row[3]!);
      const destinations = new Set<VendorKind>();
      if (row[4] === '✓') destinations.add('ga4');
      if (row[5] === '✓') destinations.add('db');
      summary.push({ name: name[1]!, source: row[2]!, ga4Name: ga4?.[1] ?? null, destinations });
    }
  }
  return { events, summary };
}

function isOptional(schema: EventDefinition['schema'], key: string): boolean {
  const field = schema.shape[key] as { safeParse(v: unknown): { success: boolean } } | undefined;
  return field ? field.safeParse(undefined).success : false;
}

export function findDrift(
  markdown: string,
  catalog: Record<string, EventDefinition>,
  ga4NameMap: Record<string, string>,
): string[] {
  const problems: string[] = [];
  const { events, summary } = parsePlan(markdown);
  const codeNames = new Set(Object.keys(catalog));

  // --- names ---
  const headingNames = events.map((e) => e.name);
  const seen = new Set<string>();
  for (const n of headingNames) {
    if (seen.has(n)) problems.push(`Plan documents "${n}" more than once`);
    seen.add(n);
  }
  for (const n of seen) {
    if (!codeNames.has(n)) problems.push(`"${n}" is in the plan but not in events.ts`);
  }
  for (const n of codeNames) {
    if (!seen.has(n)) problems.push(`"${n}" is in events.ts but has no section in the plan`);
  }

  // --- summary table ---
  const summaryByName = new Map(summary.map((r) => [r.name, r]));
  for (const n of codeNames) {
    if (!summaryByName.has(n)) problems.push(`"${n}" is missing from the plan's summary table`);
  }
  for (const row of summary) {
    const def = catalog[row.name];
    if (!def) {
      problems.push(`"${row.name}" is in the summary table but not in events.ts`);
      continue;
    }
    if (!row.source.startsWith(def.source)) {
      problems.push(`"${row.name}": plan source "${row.source}", code source "${def.source}"`);
    }
    const codeDest = [...def.destinations].sort().join(',');
    const planDest = [...row.destinations].sort().join(',');
    if (codeDest !== planDest) {
      problems.push(`"${row.name}": plan destinations [${planDest}], code [${codeDest}]`);
    }
    const codeGa4 = ga4NameMap[row.name] ?? null;
    if (codeGa4 !== row.ga4Name) {
      problems.push(
        `"${row.name}": plan GA4 name ${row.ga4Name ?? '—'}, GA4_NAME_MAP ${codeGa4 ?? '—'}`,
      );
    }
  }

  // --- properties ---
  for (const event of events) {
    const def = catalog[event.name];
    if (!def) continue;
    const codeKeys = Object.keys(def.schema.shape);
    for (const [key, { required }] of event.properties) {
      if (!codeKeys.includes(key)) {
        problems.push(`"${event.name}.${key}" is in the plan but not in the schema`);
      } else if (required === isOptional(def.schema, key)) {
        problems.push(
          `"${event.name}.${key}": plan says ${required ? 'required' : 'optional'}, schema disagrees`,
        );
      }
    }
    for (const key of codeKeys) {
      if (!event.properties.has(key)) {
        problems.push(`"${event.name}.${key}" is in the schema but not in the plan`);
      }
    }
  }

  return problems;
}
