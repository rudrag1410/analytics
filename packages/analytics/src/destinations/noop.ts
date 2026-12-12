import type { Destination, DestinationKind } from '../types';

/** Swallows everything. Use when analytics must be wired but inert. */
export class NoopDestination implements Destination {
  readonly name = 'noop';
  constructor(readonly kind: DestinationKind = 'debug') {}
  handle(): void {}
}
