/**
 * @habitloop/analytics: the single typed tracking layer (docs/ANALYTICS.md §2).
 * Source of truth for events: docs/TRACKING_PLAN.md.
 */
export * from './attribution';
export * from './consent';
export { buildEnvelope } from './envelope';
export { AnalyticsError, type AnalyticsErrorCode } from './errors';
export {
  allowedPropertyKeys,
  catalog,
  eventNames,
  getEventDefinition,
  isEventName,
  type EventDefinition,
  type EventMap,
  type EventName,
  type EventProperties,
  type EventProps,
} from './events';
export * from './identity';
export * from './queue';
export * from './sanitize';
export { Tracker, type AnalyticsErrorInfo, type TrackerOptions } from './track';
export type * from './types';
export * from './user-properties';

export { ConsoleDestination } from './destinations/console';
export * from './destinations/ga4.mapping';
export { InMemoryDestination, type MemoryRecord } from './destinations/memory';
export { NoopDestination } from './destinations/noop';
