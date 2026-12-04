import { Hono } from 'hono';
import { requireAdmin, type AppEnv } from './auth.ts';
import { totalAttachmentBytes } from './attachments.ts';
import type { Db } from './database.ts';
import { phoneName, type HomeAssistantClient } from './home-assistant.ts';
import { getDailyRunHour, getSetting, setSetting } from './settings.ts';
import { validate } from './validation.ts';
import type { HomeAssistantStatus, Settings } from '../shared/schemas.ts';
import { notifyServiceInputSchema, settingsInputSchema } from '../shared/schemas.ts';

export type SettingsRouteDeps = {
  db: Db;
  homeAssistant: HomeAssistantClient;
};

async function readSettings(db: Db): Promise<Settings> {
  return {
    dailyRunHour: await getDailyRunHour(db),
    lastDailyRunOn: await getSetting(db, 'last_daily_run_on'),
    attachmentsBytes: await totalAttachmentBytes(db),
  };
}

export function settingsRoutes({ db, homeAssistant }: SettingsRouteDeps) {
  return new Hono<AppEnv>()
    .get('/home-assistant/status', async (c) => {
      const status: HomeAssistantStatus = { enabled: homeAssistant.enabled, error: false, phones: [] };
      if (homeAssistant.enabled) {
        try {
          status.phones = (await homeAssistant.listNotifyServices()).map((service) => ({ service, name: phoneName(service) }));
        } catch (error) {
          console.error('Cannot list the phones:', error);
          status.error = true;
        }
      }
      return c.json(status);
    })
    .put('/me/notify-service', validate('json', notifyServiceInputSchema), async (c) => {
      const { service } = c.req.valid('json');
      await db.updateTable('users').set({ notify_service: service }).where('id', '=', c.get('user').id).execute();
      return c.json({ notifyService: service }, 200);
    })
    .post('/me/notify-test', async (c) => {
      const service = c.get('user').notifyService;
      if (!homeAssistant.enabled) {
        return c.json({ error: 'Home Assistant integration is disabled' }, 400);
      }
      if (!service) {
        return c.json({ error: 'No phone chosen' }, 400);
      }
      try {
        await homeAssistant.notify(service, {
          title: 'my-upkeep',
          message: 'Notification de test : les rappels d’entretien arriveront sur ce téléphone.',
          url: await homeAssistant.panelPath(),
        });
      } catch (error) {
        console.error('Test notification failed:', error);
        return c.json({ error: 'Home Assistant refused the notification' }, 502);
      }
      return c.json({ sent: true }, 200);
    })
    .get('/settings', async (c) => c.json(await readSettings(db)))
    .put('/settings', requireAdmin, validate('json', settingsInputSchema), async (c) => {
      await setSetting(db, 'daily_run_hour', String(c.req.valid('json').dailyRunHour));
      return c.json(await readSettings(db), 200);
    });
}
