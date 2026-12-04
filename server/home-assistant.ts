import { z } from 'zod';
import type { HomeAssistantApi } from './config.ts';

export type Notification = {
  title: string;
  message: string;
  /** Path in the Home Assistant frontend opened when the notification is tapped. */
  url?: string | null;
};

export type HomeAssistantClient = {
  enabled: boolean;
  /** Notify services of the phones (mobile_app_*), sorted. */
  listNotifyServices(): Promise<string[]>;
  notify(service: string, notification: Notification): Promise<void>;
  /** Frontend path of the add-on panel, or null outside the add-on. */
  panelPath(): Promise<string | null>;
};

export class HomeAssistantError extends Error {}

const servicesSchema = z.array(
  z.object({
    domain: z.string(),
    services: z.record(z.string(), z.unknown()),
  }),
);

const addonInfoSchema = z.object({ data: z.object({ slug: z.string() }) });

export const NOTIFY_SERVICE_PATTERN = /^mobile_app_[a-z0-9_]+$/;

export type HomeAssistantOptions = {
  api: HomeAssistantApi | null;
  /** Supervisor API, inside the add-on only. */
  supervisor?: { url: string; token: string } | null;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

export function createHomeAssistantClient(options: HomeAssistantOptions): HomeAssistantClient {
  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const api = options.api;
  let panelPathCache: Promise<string | null> | null = null;

  async function call(baseUrl: string, token: string, path: string, init: RequestInit = {}): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new HomeAssistantError(`Home Assistant unreachable (${path}): ${String(error)}`);
    }
    if (!response.ok) {
      throw new HomeAssistantError(`Home Assistant answered ${response.status} (${path})`);
    }
    const text = await response.text();
    return text === '' ? null : (JSON.parse(text) as unknown);
  }

  return {
    enabled: api !== null,

    async listNotifyServices() {
      if (!api) {
        return [];
      }
      const parsed = servicesSchema.safeParse(await call(api.url, api.token, '/services'));
      if (!parsed.success) {
        throw new HomeAssistantError('Unexpected answer from /api/services');
      }
      const notify = parsed.data.find((entry) => entry.domain === 'notify');
      return Object.keys(notify?.services ?? {})
        .filter((name) => NOTIFY_SERVICE_PATTERN.test(name))
        .sort();
    },

    async notify(service, notification) {
      if (!api) {
        throw new HomeAssistantError('Home Assistant integration is disabled');
      }
      if (!NOTIFY_SERVICE_PATTERN.test(service)) {
        throw new HomeAssistantError(`Invalid notify service: ${service}`);
      }
      const data = notification.url
        ? { url: notification.url, clickAction: notification.url, group: 'my-upkeep' }
        : { group: 'my-upkeep' };
      await call(api.url, api.token, `/services/notify/${service}`, {
        method: 'POST',
        body: JSON.stringify({ title: notification.title, message: notification.message, data }),
      });
    },

    panelPath() {
      const supervisor = options.supervisor;
      if (!supervisor) {
        return Promise.resolve(null);
      }
      panelPathCache ??= call(supervisor.url, supervisor.token, '/addons/self/info')
        .then((body) => `/hassio/ingress/${addonInfoSchema.parse(body).data.slug}`)
        .catch((error: unknown) => {
          console.error('Cannot read the add-on slug:', error);
          panelPathCache = null;
          return null;
        });
      return panelPathCache;
    },
  };
}

/** "mobile_app_iphone_de_lea" → "iphone de lea". */
export function phoneName(service: string): string {
  return service.replace(/^mobile_app_/, '').replace(/_/g, ' ');
}
