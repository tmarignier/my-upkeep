import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { runDaily, runDailyIfDue, shouldRun, MAX_SEPARATE_NOTIFICATIONS } from '../server/daily-run.ts';
import { setupDatabase, type Db } from '../server/database.ts';
import { createHomeAssistantClient, phoneName, type HomeAssistantClient } from '../server/home-assistant.ts';
import { getSetting } from '../server/settings.ts';
import type { HomeAssistantStatus, Settings } from '../shared/schemas.ts';
import { startFakeHomeAssistant, type FakeHomeAssistant } from './fake-home-assistant.ts';
import { json, jsonHeaders, LEA, PAUL } from './helpers.ts';

let fake: FakeHomeAssistant;
let db: Db;
let homeAssistant: HomeAssistantClient;
let now = new Date(2026, 11, 4, 10, 0);

function app(admins: string[] = ['lea']) {
  return createApp({
    db,
    config: { inAddon: false, devUser: null, admins },
    version: 'test',
    now: () => now,
    getRemoteAddress: () => '127.0.0.1',
    homeAssistant,
  });
}

function send(method: string, path: string, body?: unknown, user = LEA) {
  return app().request(path, { method, headers: jsonHeaders(user), body: body === undefined ? undefined : JSON.stringify(body) });
}

beforeEach(async () => {
  fake = await startFakeHomeAssistant();
  db = await setupDatabase(':memory:');
  homeAssistant = createHomeAssistantClient({
    api: { url: `${fake.url}/api`, token: 'secret' },
    supervisor: { url: fake.url, token: 'supervisor-secret' },
  });
  now = new Date(2026, 11, 4, 10, 0);
});

afterEach(async () => {
  await fake.close();
});

describe('Home Assistant client', () => {
  it('lists the phones and sends notifications with the token', async () => {
    expect(await homeAssistant.listNotifyServices()).toEqual(['mobile_app_iphone_de_lea', 'mobile_app_pixel_paul']);
    await homeAssistant.notify('mobile_app_pixel_paul', { title: 'T', message: 'M', url: '/hassio/ingress/x' });
    expect(fake.calls.at(-1)).toEqual({
      method: 'POST',
      path: '/api/services/notify/mobile_app_pixel_paul',
      authorization: 'Bearer secret',
      body: { title: 'T', message: 'M', data: { url: '/hassio/ingress/x', clickAction: '/hassio/ingress/x', group: 'my-upkeep' } },
    });
  });

  it('reads the panel path from the Supervisor', async () => {
    expect(await homeAssistant.panelPath()).toBe('/hassio/ingress/abc123_my_upkeep');
    expect(fake.calls.at(-1)?.authorization).toBe('Bearer supervisor-secret');
  });

  it('is disabled without API', async () => {
    const disabled = createHomeAssistantClient({ api: null });
    expect(disabled.enabled).toBe(false);
    expect(await disabled.listNotifyServices()).toEqual([]);
    await expect(disabled.notify('mobile_app_x', { title: '', message: '' })).rejects.toThrow();
  });

  it('refuses an invalid service name', async () => {
    await expect(homeAssistant.notify('../../config', { title: '', message: '' })).rejects.toThrow();
  });

  it('names the phones', () => {
    expect(phoneName('mobile_app_iphone_de_lea')).toBe('iphone de lea');
  });
});

describe('phone settings', () => {
  it('shows the phones and saves the chosen one', async () => {
    const status = await json<HomeAssistantStatus>(send('GET', '/api/home-assistant/status'));
    expect(status).toEqual({
      enabled: true,
      error: false,
      phones: [
        { service: 'mobile_app_iphone_de_lea', name: 'iphone de lea' },
        { service: 'mobile_app_pixel_paul', name: 'pixel paul' },
      ],
    });
    expect((await send('PUT', '/api/me/notify-service', { service: 'mobile_app_iphone_de_lea' })).status).toBe(200);
    expect(await json(send('GET', '/api/me'))).toMatchObject({ notifyService: 'mobile_app_iphone_de_lea' });
    expect((await send('PUT', '/api/me/notify-service', { service: 'light.turn_on' })).status).toBe(400);
  });

  it('reports Home Assistant errors without failing', async () => {
    fake.failing = true;
    expect(await json<HomeAssistantStatus>(send('GET', '/api/home-assistant/status'))).toMatchObject({ enabled: true, error: true });
  });

  it('sends a test notification', async () => {
    expect((await send('POST', '/api/me/notify-test', {})).status).toBe(400);
    await send('PUT', '/api/me/notify-service', { service: 'mobile_app_iphone_de_lea' });
    expect((await send('POST', '/api/me/notify-test', {})).status).toBe(200);
    expect(fake.calls.at(-1)).toMatchObject({ path: '/api/services/notify/mobile_app_iphone_de_lea', body: { data: { url: '/hassio/ingress/abc123_my_upkeep' } } });
    fake.failing = true;
    expect((await send('POST', '/api/me/notify-test', {})).status).toBe(502);
  });
});

describe('settings', () => {
  it('lets only administrators change the daily run hour', async () => {
    expect(await json<Settings>(send('GET', '/api/settings'))).toEqual({ dailyRunHour: 9, lastDailyRunOn: null, attachmentsBytes: 0 });
    expect((await send('PUT', '/api/settings', { dailyRunHour: 7 }, PAUL)).status).toBe(403);
    expect(await json<Settings>(send('PUT', '/api/settings', { dailyRunHour: 7 }))).toMatchObject({ dailyRunHour: 7 });
    expect((await send('PUT', '/api/settings', { dailyRunHour: 24 })).status).toBe(400);
  });
});

describe('daily run', () => {
  async function seed() {
    await send('GET', '/api/me', undefined, LEA);
    await send('GET', '/api/me', undefined, PAUL);
    await send('PUT', '/api/me/notify-service', { service: 'mobile_app_iphone_de_lea' }, LEA);
    await send('POST', '/api/equipment', {
      name: 'Clio',
      kind: 'car',
      hasOdometer: true,
      tasks: [
        { name: 'Contrôle technique', dueOn: '2026-12-20' },
        { name: 'Vidange', dueOn: '2027-06-01' },
      ],
    });
  }

  const notifyCalls = () => fake.calls.filter((call) => call.path.startsWith('/api/services/notify/'));

  it('decides when to run', () => {
    expect(shouldRun(null, '2026-12-04', 9, 9)).toBe(true);
    expect(shouldRun('2026-12-03', '2026-12-04', 8, 9)).toBe(false);
    expect(shouldRun('2026-12-04', '2026-12-04', 23, 9)).toBe(false);
    // Caught up later in the day after a stop.
    expect(shouldRun('2026-12-01', '2026-12-04', 15, 9)).toBe(true);
  });

  it('notifies the tasks that became soon, once, to the members who chose a phone', async () => {
    await seed();
    expect(await runDaily({ db, homeAssistant, now: () => now })).toEqual({ sent: 1, failed: 0 });
    expect(notifyCalls()).toMatchObject([
      {
        path: '/api/services/notify/mobile_app_iphone_de_lea',
        body: { title: 'Clio : Contrôle technique', message: 'À faire le 20 décembre.', data: { url: '/hassio/ingress/abc123_my_upkeep' } },
      },
    ]);
    // Not again the next day.
    now = new Date(2026, 11, 5, 10, 0);
    expect(await runDaily({ db, homeAssistant, now: () => now })).toEqual({ sent: 0, failed: 0 });
    // But again when it becomes overdue.
    now = new Date(2026, 11, 21, 10, 0);
    await runDaily({ db, homeAssistant, now: () => now });
    expect(notifyCalls().at(-1)?.body).toMatchObject({ message: 'En retard : à faire le 20 décembre.' });
  });

  it('retries a failed notification at the next run', async () => {
    await seed();
    fake.failing = true;
    expect(await runDaily({ db, homeAssistant, now: () => now })).toEqual({ sent: 0, failed: 1 });
    fake.failing = false;
    expect(await runDaily({ db, homeAssistant, now: () => now })).toEqual({ sent: 1, failed: 0 });
  });

  it('sends one summary when many tasks are due', async () => {
    await send('PUT', '/api/me/notify-service', { service: 'mobile_app_iphone_de_lea' });
    const tasks = Array.from({ length: MAX_SEPARATE_NOTIFICATIONS + 1 }, (_, i) => ({ name: `Tâche ${i + 1}`, dueOn: '2026-12-01' }));
    await send('POST', '/api/equipment', { name: 'Maison', kind: 'other_home', hasOdometer: false, tasks });
    expect(await runDaily({ db, homeAssistant, now: () => now })).toEqual({ sent: 1, failed: 0 });
    expect(notifyCalls()[0]?.body).toMatchObject({ title: 'Entretien : 4 tâches' });
  });

  it('runs once a day after the chosen hour', async () => {
    await seed();
    now = new Date(2026, 11, 4, 8, 59);
    expect(await runDailyIfDue({ db, homeAssistant, now: () => now })).toBeNull();
    now = new Date(2026, 11, 4, 9, 0);
    expect(await runDailyIfDue({ db, homeAssistant, now: () => now })).toEqual({ sent: 1, failed: 0 });
    expect(await getSetting(db, 'last_daily_run_on')).toBe('2026-12-04');
    expect(await runDailyIfDue({ db, homeAssistant, now: () => now })).toBeNull();
  });
});
