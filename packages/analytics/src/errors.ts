export type AnalyticsErrorCode =
  | 'unknown_event'
  | 'invalid_properties'
  | 'source_mismatch'
  | 'invalid_user_id'
  | 'invalid_event_id'
  | 'destination_failed';

export class AnalyticsError extends Error {
  override readonly name = 'AnalyticsError';

  constructor(
    readonly code: AnalyticsErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}
