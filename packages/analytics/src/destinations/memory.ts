import type { Destination, DestinationKind, Envelope, UserTraits } from '../types';

export type MemoryRecord =
  | { type: 'track'; envelope: Envelope }
  | { type: 'identify'; userId: string; traits: UserTraits }
  | { type: 'reset' };

/**
 * Records everything it receives. For tests (pass `kind: 'ga4'` etc. to emulate a vendor's
 * routing and consent rules) and as the data source for the on-screen debug panel.
 */
export class InMemoryDestination implements Destination {
  readonly records: MemoryRecord[] = [];
  private readonly listeners = new Set<(record: MemoryRecord) => void>();

  constructor(
    readonly kind: DestinationKind = 'debug',
    readonly name: string = `memory:${kind}`,
    private readonly limit = 500,
  ) {}

  get events(): Envelope[] {
    return this.records.flatMap((r) => (r.type === 'track' ? [r.envelope] : []));
  }

  get eventNames(): string[] {
    return this.events.map((e) => e.event_name);
  }

  handle(envelope: Envelope): void {
    this.push({ type: 'track', envelope });
  }

  identify(userId: string, traits: UserTraits): void {
    this.push({ type: 'identify', userId, traits });
  }

  reset(): void {
    this.push({ type: 'reset' });
  }

  clear(): void {
    this.records.length = 0;
  }

  subscribe(listener: (record: MemoryRecord) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private push(record: MemoryRecord): void {
    this.records.push(record);
    if (this.records.length > this.limit) this.records.shift();
    for (const l of this.listeners) l(record);
  }
}
