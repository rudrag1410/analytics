/**
 * Node-only entry (`@habitloop/analytics/server`): server destinations used by the API's background jobs.
 */
export {
  DbDestination,
  toAnalyticsEventRow,
  type AnalyticsEventRow,
  type AnalyticsEventWriter,
} from './destinations/db.server';
export {
  Ga4MeasurementProtocolDestination,
  pseudoClientId,
  toGa4MpPayload,
  type Ga4MeasurementProtocolOptions,
  type Ga4MpPayload,
} from './destinations/ga4.server';
export {
  REMINDER_LINK_MAX_AGE_S,
  signReminderLink,
  verifyReminderLink,
  type ReminderLinkPayload,
} from './tracked-links';
