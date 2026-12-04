import { describe, expect, it } from 'vitest';
import type { DashboardItem, EquipmentDetail, MaintenanceTask, Template } from '../shared/schemas.ts';
import { BUILTIN_TEMPLATES } from '../server/builtin-templates.ts';
import { createTestApp, json, jsonHeaders, LEA } from './helpers.ts';

const CLIO = { name: 'Clio', kind: 'car', inServiceOn: '2020-01-15', hasOdometer: true };
const BOILER = { name: 'Chaudière', kind: 'boiler', hasOdometer: false };

async function setup() {
  const test = await createTestApp();
  const send = (method: string, path: string, body: unknown) =>
    test.app.request(path, { method, headers: jsonHeaders(), body: JSON.stringify(body) });
  const get = (path: string) => test.app.request(path, { headers: LEA });
  return { ...test, send, get };
}

describe('templates', () => {
  it('lists the built-in templates with their tasks', async () => {
    const { get } = await setup();
    const templates = await json<Template[]>(get('/api/templates'));
    expect(templates).toHaveLength(BUILTIN_TEMPLATES.length);
    const car = templates.find((t) => t.kind === 'car');
    expect(car).toMatchObject({ name: 'Voiture thermique', isBuiltin: true });
    expect(car?.tasks[0]).toEqual({ name: 'Vidange et filtre à huile', intervalMonths: 12, intervalKm: 15000, notes: null });
  });
});

describe('maintenance tasks', () => {
  it('creates equipment with the tasks chosen from a template', async () => {
    const { send, get } = await setup();
    const response = await send('POST', '/api/equipment', {
      ...CLIO,
      tasks: [
        { name: 'Vidange', intervalMonths: 12, intervalKm: 15000 },
        { name: 'Contrôle technique', intervalMonths: 24, baselineOn: '2026-01-10' },
      ],
    });
    expect(response.status).toBe(201);
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.tasks.map((t) => t.name)).toEqual(['Vidange', 'Contrôle technique']);
    expect(detail.tasks[0]?.schedule).toMatchObject({ dueOn: '2021-01-15', status: 'overdue', baselineSource: 'default' });
    expect(detail.tasks[1]?.schedule).toMatchObject({ dueOn: '2028-01-10', status: 'ok', baselineSource: 'baseline' });
  });

  it('refuses mileage tasks on equipment without odometer', async () => {
    const { send } = await setup();
    expect((await send('POST', '/api/equipment', { ...BOILER, tasks: [{ name: 'X', intervalKm: 1000 }] })).status).toBe(400);
    await send('POST', '/api/equipment', BOILER);
    expect((await send('POST', '/api/equipment/1/tasks', { name: 'X', intervalKm: 1000 })).status).toBe(400);
    expect((await send('POST', '/api/equipment/1/tasks', { name: 'Entretien', intervalMonths: 12 })).status).toBe(201);
  });

  it('refuses a task both periodic and one-off, or neither', async () => {
    const { send } = await setup();
    await send('POST', '/api/equipment', CLIO);
    expect((await send('POST', '/api/equipment/1/tasks', { name: 'X' })).status).toBe(400);
    expect((await send('POST', '/api/equipment/1/tasks', { name: 'X', intervalMonths: 12, dueOn: '2027-01-01' })).status).toBe(400);
    expect((await send('POST', '/api/equipment/1/tasks', { name: 'Courroie', dueMileage: 120000 })).status).toBe(201);
  });

  it('updates, snoozes and deletes a task', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment', CLIO);
    await send('POST', '/api/equipment/1/tasks', { name: 'Fin de garantie', dueOn: '2026-12-20' });
    const updated = await json<MaintenanceTask>(send('PUT', '/api/tasks/1', { name: 'Fin de garantie', dueOn: '2026-12-15', soonDays: 5 }));
    expect(updated.schedule).toMatchObject({ dueOn: '2026-12-15', status: 'ok' });

    await send('PUT', '/api/tasks/1', { name: 'Fin de garantie', dueOn: '2026-12-15' });
    expect((await send('POST', '/api/tasks/1/snooze', { until: '2026-12-04' })).status).toBe(400);
    const snoozed = await json<MaintenanceTask>(send('POST', '/api/tasks/1/snooze', { until: '2026-12-10' }));
    expect(snoozed).toMatchObject({ snoozedUntil: '2026-12-10', schedule: { status: 'ok', snoozed: true } });
    const unsnoozed = await json<MaintenanceTask>(send('POST', '/api/tasks/1/snooze', { until: null }));
    expect(unsnoozed.schedule.status).toBe('soon');

    expect((await send('DELETE', '/api/tasks/1', undefined)).status).toBe(204);
    expect((await json<EquipmentDetail>(get('/api/equipment/1'))).tasks).toEqual([]);
    expect((await send('PUT', '/api/tasks/1', { name: 'X', dueOn: '2027-01-01' })).status).toBe(404);
  });
});

describe('dashboard', () => {
  it('lists overdue then soon tasks of the equipment in use, most urgent first', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment', { ...CLIO, tasks: [{ name: 'Vidange', intervalKm: 15000, baselineMileage: 66000 }] });
    await send('POST', '/api/equipment/1/readings', { readOn: '2026-10-05', mileage: 78000 });
    await send('POST', '/api/equipment/1/readings', { readOn: '2026-12-04', mileage: 80500 });
    await send('POST', '/api/equipment', { ...BOILER, tasks: [{ name: 'Entretien annuel', dueOn: '2026-12-01' }, { name: 'Ramonage', dueOn: '2027-06-01' }] });
    await send('POST', '/api/equipment', { name: 'Vieux vélo', kind: 'bike', hasOdometer: false, tasks: [{ name: 'Révision', dueOn: '2026-01-01' }] });
    await send('POST', '/api/equipment/3/archive', { archived: true });

    const items = await json<DashboardItem[]>(get('/api/dashboard'));
    expect(items.map((i) => [i.equipment.name, i.task.name, i.task.schedule.status])).toEqual([
      ['Chaudière', 'Entretien annuel', 'overdue'],
      ['Clio', 'Vidange', 'soon'],
    ]);
    expect(items[1]?.task.schedule).toMatchObject({ remainingKm: 500, uncertain: false });
  });

  it('is empty without equipment', async () => {
    const { get } = await setup();
    expect(await json<DashboardItem[]>(get('/api/dashboard'))).toEqual([]);
  });
});
