import { describe, expect, it } from 'vitest';
import type { Component, DashboardItem, EquipmentDetail, MaintenanceTask } from '../shared/schemas.ts';
import { taskNotification } from '../server/daily-run.ts';
import { createTestApp, json, jsonHeaders, LEA } from './helpers.ts';

const CLIO = { name: 'Clio', kind: 'car', inServiceOn: '2020-01-15', hasOdometer: true };

async function setup() {
  const test = await createTestApp();
  const send = (method: string, path: string, body: unknown) =>
    test.app.request(path, { method, headers: jsonHeaders(), body: JSON.stringify(body) });
  const get = (path: string) => test.app.request(path, { headers: LEA });
  await send('POST', '/api/equipment', CLIO);
  await send('POST', '/api/equipment/1/readings', { readOn: '2025-11-01', mileage: 50_000 });
  await send('POST', '/api/equipment/1/readings', { readOn: '2026-04-01', mileage: 54_000 });
  await send('POST', '/api/equipment/1/readings', { readOn: '2026-11-10', mileage: 61_000 });
  await send('POST', '/api/equipment/1/readings', { readOn: '2026-12-01', mileage: 62_000 });
  return { ...test, send, get };
}

describe('components', () => {
  it('creates a mounted component and counts its km since mounting', async () => {
    const { send, get } = await setup();
    const response = await send('POST', '/api/equipment/1/components', {
      name: 'Pneus hiver',
      mount: { on: '2026-11-10', mileage: 61_000 },
    });
    expect(response.status).toBe(201);
    expect(await json<Component>(response)).toMatchObject({ name: 'Pneus hiver', mounted: true, mileage: 1_000 });
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.components.map((c) => c.name)).toEqual(['Pneus hiver']);
  });

  it('swaps summer and winter tyres in one step', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/components', { name: 'Pneus été', mount: { on: '2026-04-01', mileage: 54_000 } });
    await send('POST', '/api/equipment/1/components', { name: 'Pneus hiver' });
    const swap = await send('POST', '/api/components/2/mount', { on: '2026-11-10', mileage: 61_000, removeIds: [1] });
    expect(swap.status).toBe(200);
    expect(await json<Component>(swap)).toMatchObject({ mounted: true, mileage: 1_000 });
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.components.find((c) => c.name === 'Pneus été')).toMatchObject({ mounted: false, mileage: 7_000 });
  });

  it('refuses to mount twice, to remove a stored component, or a date in the future', async () => {
    const { send } = await setup();
    await send('POST', '/api/equipment/1/components', { name: 'Chaîne', mount: { on: '2026-04-01' } });
    expect((await send('POST', '/api/components/1/mount', { on: '2026-12-01' })).status).toBe(409);
    expect((await send('POST', '/api/components/1/remove', { on: '2026-03-01' })).status).toBe(409);
    expect((await send('POST', '/api/components/1/remove', { on: '2027-01-01' })).status).toBe(400);
    expect((await send('POST', '/api/components/1/remove', { on: '2026-12-01' })).status).toBe(200);
    expect((await send('POST', '/api/components/1/remove', { on: '2026-12-02' })).status).toBe(409);
  });

  it('schedules a component task on the component km, and shows it on the dashboard', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/components', { name: 'Pneus hiver', mount: { on: '2025-11-01', mileage: 50_000 } });
    await send('POST', '/api/components/1/remove', { on: '2026-04-01', mileage: 54_000 });
    await send('POST', '/api/components/1/mount', { on: '2026-11-10', mileage: 61_000 });
    const created = await send('POST', '/api/equipment/1/tasks', { name: 'Remplacer', intervalKm: 5_500, componentId: 1 });
    expect(created.status).toBe(201);
    const task = await json<MaintenanceTask>(created);
    expect(task).toMatchObject({ componentId: 1, componentName: 'Pneus hiver' });
    expect(task.schedule).toMatchObject({ dueMileage: 5_500, remainingKm: 500, status: 'soon' });
    const dashboard = await json<DashboardItem[]>(get('/api/dashboard'));
    expect(dashboard.map((item) => item.task.componentName)).toEqual(['Pneus hiver']);
    const [item] = dashboard;
    expect(item && taskNotification(item, '2026-12-04')).toMatchObject({
      title: 'Clio : Remplacer (Pneus hiver)',
      message: expect.stringMatching(/^À faire à 5\s500\skm de la pièce, vers le 3 avril 2027\.$/u),
    });
  });

  it('restarts a component task from an intervention, at the component km of that day', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/components', { name: 'Plaquettes', mount: { on: '2025-11-01', mileage: 50_000 } });
    const task = await json<MaintenanceTask>(send('POST', '/api/equipment/1/tasks', { name: 'Changer', intervalKm: 10_000, componentId: 1 }));
    await send('POST', '/api/equipment/1/interventions', { doneOn: '2026-04-01', mileage: 54_000, description: 'Plaquettes', taskIds: [task.id] });
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.tasks[0]?.schedule).toMatchObject({ baselineMileage: 4_000, dueMileage: 14_000, remainingKm: 2_000 });
  });

  it('hides the tasks of an archived component, and deletes them with it', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/components', { name: 'Chaîne' });
    await send('POST', '/api/equipment/1/tasks', { name: 'Changer', intervalKm: 3_000, componentId: 1 });
    expect((await send('POST', '/api/components/1/archive', { archived: true })).status).toBe(200);
    expect((await json<EquipmentDetail>(get('/api/equipment/1'))).tasks).toHaveLength(0);
    expect((await send('POST', '/api/equipment/1/tasks', { name: 'X', intervalKm: 1, componentId: 1 })).status).toBe(400);
    await send('POST', '/api/components/1/archive', { archived: false });
    expect((await json<EquipmentDetail>(get('/api/equipment/1'))).tasks).toHaveLength(1);
    expect((await send('DELETE', '/api/components/1', undefined)).status).toBe(204);
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.tasks).toHaveLength(0);
    expect(detail.components).toHaveLength(0);
  });

  it('refuses a task on the component of another equipment', async () => {
    const { send } = await setup();
    await send('POST', '/api/equipment', { name: 'Vélo', kind: 'bike', hasOdometer: true });
    await send('POST', '/api/equipment/2/components', { name: 'Chaîne' });
    expect((await send('POST', '/api/equipment/1/tasks', { name: 'Changer', intervalKm: 3_000, componentId: 1 })).status).toBe(400);
  });

  it('deletes a mount period entered by mistake', async () => {
    const { send } = await setup();
    const component = await json<Component>(send('POST', '/api/equipment/1/components', { name: 'Chaîne', mount: { on: '2026-04-01' } }));
    const mountId = component.mounts[0]?.id;
    expect((await send('DELETE', `/api/component-mounts/${mountId}`, undefined)).status).toBe(204);
    expect((await send('POST', '/api/components/1/remove', { on: '2026-12-01' })).status).toBe(409);
  });
});
