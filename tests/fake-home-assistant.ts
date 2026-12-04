import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export type RecordedCall = { method: string; path: string; authorization: string | undefined; body: unknown };

/** A fake Home Assistant (and Supervisor) API that records the calls it receives. */
export type FakeHomeAssistant = {
  url: string;
  calls: RecordedCall[];
  notifyServices: string[];
  /** When true, every call answers 500. */
  failing: boolean;
  close(): Promise<void>;
};

export async function startFakeHomeAssistant(): Promise<FakeHomeAssistant> {
  const fake: Omit<FakeHomeAssistant, 'url' | 'close'> = {
    calls: [],
    notifyServices: ['mobile_app_iphone_de_lea', 'mobile_app_pixel_paul'],
    failing: false,
  };
  const server: Server = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      const path = req.url ?? '';
      fake.calls.push({
        method: req.method ?? '',
        path,
        authorization: req.headers.authorization,
        body: raw === '' ? null : (JSON.parse(raw) as unknown),
      });
      res.setHeader('Content-Type', 'application/json');
      if (fake.failing) {
        res.statusCode = 500;
        res.end('{"message":"boom"}');
        return;
      }
      if (path === '/api/services') {
        const services = Object.fromEntries([...fake.notifyServices, 'persistent_notification', 'send_message'].map((s) => [s, {}]));
        res.end(JSON.stringify([{ domain: 'light', services: { turn_on: {} } }, { domain: 'notify', services }]));
      } else if (path.startsWith('/api/services/notify/')) {
        res.end('[]');
      } else if (path === '/addons/self/info') {
        res.end(JSON.stringify({ result: 'ok', data: { slug: 'abc123_my_upkeep' } }));
      } else {
        res.statusCode = 404;
        res.end('{}');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return Object.assign(fake, {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  });
}
