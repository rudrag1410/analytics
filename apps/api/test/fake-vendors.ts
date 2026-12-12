import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Recorded {
  method: string;
  path: string;
  body: string;
}

/** A local HTTP server standing in for GA4. `respond` can change during a test. */
export async function fakeVendor(
  respond: (req: Recorded) => { status: number; body: string },
): Promise<{
  url: string;
  port: number;
  requests: Recorded[];
  respond: typeof respond;
  close(): Promise<void>;
}> {
  const state = { requests: [] as Recorded[], respond };
  const read = (req: IncomingMessage) =>
    new Promise<string>((resolve) => {
      let data = '';
      req.on('data', (c: Buffer) => (data += c.toString()));
      req.on('end', () => resolve(data));
    });
  const server: Server = createServer((req, res) => {
    void read(req).then((body) => {
      const recorded = { method: req.method ?? '', path: req.url ?? '', body };
      state.requests.push(recorded);
      const out = state.respond(recorded);
      res.writeHead(out.status, { 'content-type': 'application/json' }).end(out.body);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    port,
    get requests() {
      return state.requests;
    },
    get respond() {
      return state.respond;
    },
    set respond(fn) {
      state.respond = fn;
    },
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
