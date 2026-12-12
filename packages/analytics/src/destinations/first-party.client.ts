import type { Destination, Envelope } from '../types';

export interface FirstPartyOptions {
  /** Same-origin ingest endpoint, e.g. /v1/analytics/events. */
  endpoint: string;
  /** Flush when this many events are queued (the endpoint accepts at most 50). */
  batchSize?: number;
  flushIntervalMs?: number;
  /** Events kept while the endpoint is unreachable; the oldest are dropped beyond this. */
  maxQueue?: number;
  fetch?: typeof fetch;
  sendBeacon?: (url: string, data: Blob) => boolean;
  /** Subscribe to "page is going away" (defaults to pagehide + visibilitychange). */
  onPageHide?: (flush: () => void) => void;
}

/**
 * The browser's first-party copy (`POST /v1/analytics/events` → DB). Not a vendor: no SDK, our own
 * origin. Batches events, flushes on an interval and with sendBeacon when the page is hidden.
 */
export class FirstPartyDestination implements Destination {
  readonly name = 'first-party';
  readonly kind = 'db' as const;
  private queue: Envelope[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private readonly batchSize: number;
  private readonly maxQueue: number;

  constructor(private readonly options: FirstPartyOptions) {
    this.batchSize = Math.min(options.batchSize ?? 20, 50);
    this.maxQueue = options.maxQueue ?? 200;
    const onHide =
      options.onPageHide ??
      ((flush: () => void) => {
        addEventListener('pagehide', flush);
        addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') flush();
        });
      });
    onHide(() => this.flushWithBeacon());
  }

  handle(envelope: Envelope): void {
    this.queue.push(envelope);
    if (this.queue.length > this.maxQueue) this.queue.splice(0, this.queue.length - this.maxQueue);
    if (this.queue.length >= this.batchSize) void this.flush();
    else this.timer ??= setTimeout(() => void this.flush(), this.options.flushIntervalMs ?? 2000);
  }

  /** Send queued events. On failure they stay queued for the next flush. */
  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.inFlight || this.queue.length === 0) return;
    const batch = this.queue.splice(0, this.batchSize);
    this.inFlight = true;
    try {
      const res = await (this.options.fetch ?? globalThis.fetch)(this.options.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ events: batch }),
        credentials: 'same-origin',
        keepalive: true,
      });
      // 4xx means the batch itself is unacceptable (it will never succeed): drop it.
      if (res.status >= 500 || res.status === 429) this.queue.unshift(...batch);
    } catch {
      this.queue.unshift(...batch); // offline: retry on the next flush
    } finally {
      this.inFlight = false;
    }
    if (this.queue.length > 0) this.timer ??= setTimeout(() => void this.flush(), 5000);
  }

  private flushWithBeacon(): void {
    const send = this.options.sendBeacon ?? navigator.sendBeacon?.bind(navigator);
    while (this.queue.length > 0 && send) {
      const batch = this.queue.slice(0, this.batchSize);
      const blob = new Blob([JSON.stringify({ events: batch })], { type: 'application/json' });
      if (!send(this.options.endpoint, blob)) break;
      this.queue.splice(0, batch.length);
    }
  }
}
