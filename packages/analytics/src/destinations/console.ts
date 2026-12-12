import type { Destination, Envelope, UserTraits } from '../types';

type Logger = Pick<Console, 'log'>;

/** Debug mode: logs every event the tracker accepts, before vendor routing and consent. */
export class ConsoleDestination implements Destination {
  readonly name = 'console';
  readonly kind = 'debug' as const;

  constructor(private readonly logger: Logger = console) {}

  handle(e: Envelope): void {
    this.logger.log(`[analytics] ${e.event_name}`, e.properties, {
      event_id: e.event_id,
      user_id: e.user_id,
      anonymous_id: e.anonymous_id,
      source: e.source,
    });
  }

  identify(userId: string, traits: UserTraits): void {
    this.logger.log('[analytics] identify', userId, traits);
  }

  reset(): void {
    this.logger.log('[analytics] reset');
  }
}
