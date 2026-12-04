import { describe, expect, it } from 'vitest';
import type { EquipmentDetail, Intervention, InterventionHistory, Part, Reading } from '../shared/schemas.ts';
import { yearlyCosts } from '../server/interventions.ts';
import { createTestApp, json, jsonHeaders, LEA, PAUL } from './helpers.ts';

const CLIO = {
  name: 'Clio',
  kind: 'car',
  hasOdometer: true,
  tasks: [
    { name: 'Vidange', intervalMonths: 12, intervalKm: 15000 },
    { name: 'Filtre à air', intervalMonths: 24 },
    { name: 'Courroie', dueMileage: 120000 },
  ],
};

async function setup() {
  const test = await createTestApp();
  const send = (method: string, path: string, body?: unknown, user = LEA) =>
    test.app.request(path, { method, headers: jsonHeaders(user), body: body === undefined ? undefined : JSON.stringify(body) });
  const get = (path: string) => test.app.request(path, { headers: LEA });
  await send('POST', '/api/equipment', CLIO);
  return { ...test, send, get };
}

const REVISION = {
  doneOn: '2026-11-20',
  mileage: 80000,
  description: 'Révision annuelle',
  taskIds: [1, 2],
  costCents: 24990,
  provider: 'Garage du centre',
  parts: [
    { name: 'Huile 5W30', reference: 'Total Quartz', quantity: '4,5 L' },
    { name: 'Filtre à huile', reference: 'PH5796' },
  ],
};

describe('interventions', () => {
  it('records an intervention, its reading, and moves the due dates of covered tasks', async () => {
    const { send, get } = await setup();
    const response = await send('POST', '/api/equipment/1/interventions', REVISION, PAUL);
    expect(response.status).toBe(201);
    const intervention = await json<Intervention>(response);
    expect(intervention).toMatchObject({
      doneOn: '2026-11-20',
      mileage: 80000,
      costCents: 24990,
      provider: 'Garage du centre',
      userName: 'Paul',
      tasks: [{ id: 1, name: 'Vidange' }, { id: 2, name: 'Filtre à air' }],
      parts: [
        { name: 'Huile 5W30', reference: 'Total Quartz', quantity: '4,5 L' },
        { name: 'Filtre à huile', reference: 'PH5796', quantity: null },
      ],
    });

    const readings = await json<Reading[]>(get('/api/equipment/1/readings'));
    expect(readings).toMatchObject([{ readOn: '2026-11-20', mileage: 80000, interventionId: 1 }]);

    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    const [vidange, filter, belt] = detail.tasks;
    expect(vidange?.lastDone).toEqual({ interventionId: 1, doneOn: '2026-11-20', mileage: 80000 });
    expect(vidange?.schedule).toMatchObject({ dueOn: '2027-11-20', dueMileage: 95000, baselineSource: 'intervention' });
    expect(filter?.schedule.dueOn).toBe('2028-11-20');
    expect(belt?.lastDone).toBeNull();
  });

  it('completes a one-off task', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/interventions', { doneOn: '2026-11-01', mileage: 119000, description: 'Courroie changée', taskIds: [3] });
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.tasks[2]?.schedule).toMatchObject({ completed: true, status: 'ok' });
  });

  it('accepts an intervention without task, mileage or cost', async () => {
    const { send } = await setup();
    const response = await send('POST', '/api/equipment/1/interventions', { doneOn: '2026-06-01', description: 'Crevaison réparée' });
    expect(response.status).toBe(201);
    expect(await json<Intervention>(response)).toMatchObject({ tasks: [], parts: [], mileage: null, costCents: null });
  });

  it('refuses invalid interventions', async () => {
    const { send } = await setup();
    await send('POST', '/api/equipment', { name: 'Chaudière', kind: 'boiler', hasOdometer: false, tasks: [{ name: 'Entretien', intervalMonths: 12 }] });
    const post = (body: object) => send('POST', '/api/equipment/1/interventions', { ...REVISION, ...body });
    expect((await post({ doneOn: '2026-12-05' })).status).toBe(400);
    expect((await post({ description: '' })).status).toBe(400);
    expect((await post({ costCents: 12.5 })).status).toBe(400);
    expect((await post({ taskIds: [4] })).status).toBe(400);
    expect((await send('POST', '/api/equipment/2/interventions', { doneOn: '2026-11-01', description: 'X', mileage: 10 })).status).toBe(400);
  });

  it('refuses a mileage lower than an earlier reading, unless it is a correction', async () => {
    const { send } = await setup();
    await send('POST', '/api/equipment/1/readings', { readOn: '2026-11-01', mileage: 81000 });
    const response = await send('POST', '/api/equipment/1/interventions', REVISION);
    expect(response.status).toBe(409);
    expect((await send('POST', '/api/equipment/1/interventions', { ...REVISION, correction: true })).status).toBe(201);
  });

  it('updates an intervention and its reading, and recomputes the due dates', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/interventions', REVISION);
    const updated = await send('PUT', '/api/interventions/1', { ...REVISION, mileage: 80500, taskIds: [1], parts: [] });
    expect(updated.status).toBe(200);
    // Its own reading does not conflict with the new mileage.
    expect(await json<Intervention>(updated)).toMatchObject({ mileage: 80500, tasks: [{ id: 1 }], parts: [] });
    expect(await json<Reading[]>(get('/api/equipment/1/readings'))).toMatchObject([{ mileage: 80500, interventionId: 1 }]);
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.tasks[0]?.schedule.dueMileage).toBe(95500);
    expect(detail.tasks[1]?.lastDone).toBeNull();

    await send('PUT', '/api/interventions/1', { ...REVISION, mileage: null });
    expect(await json<Reading[]>(get('/api/equipment/1/readings'))).toEqual([]);
  });

  it('deletes an intervention with its reading', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/interventions', REVISION);
    expect((await send('DELETE', '/api/readings/1')).status).toBe(409);
    expect((await send('DELETE', '/api/interventions/1')).status).toBe(204);
    expect(await json<Reading[]>(get('/api/equipment/1/readings'))).toEqual([]);
    const detail = await json<EquipmentDetail>(get('/api/equipment/1'));
    expect(detail.tasks[0]?.lastDone).toBeNull();
    expect((await get('/api/interventions/1')).status).toBe(404);
  });

  it('lists the history with the yearly costs', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/interventions', { doneOn: '2025-03-01', description: 'Pneus', costCents: 40000 });
    await send('POST', '/api/equipment/1/interventions', REVISION);
    await send('POST', '/api/equipment/1/interventions', { doneOn: '2026-02-01', description: 'Essuie-glaces', costCents: 2500 });
    const history = await json<InterventionHistory>(get('/api/equipment/1/interventions'));
    expect(history.interventions.map((i) => i.description)).toEqual(['Révision annuelle', 'Essuie-glaces', 'Pneus']);
    expect(history.yearlyCosts).toEqual([
      { year: '2026', costCents: 27490, count: 2 },
      { year: '2025', costCents: 40000, count: 1 },
    ]);
  });

  it('suggests the parts already used on the equipment', async () => {
    const { send, get } = await setup();
    await send('POST', '/api/equipment/1/interventions', { ...REVISION, doneOn: '2025-11-20', mileage: 65000 });
    await send('POST', '/api/equipment/1/interventions', { ...REVISION, parts: [{ name: 'huile 5w30', reference: 'total quartz' }, { name: 'Bougies' }] });
    const parts = await json<Part[]>(get('/api/equipment/1/parts'));
    expect(parts.map((p) => p.name)).toEqual(['huile 5w30', 'Bougies', 'Filtre à huile']);
  });

  it('is deleted with its equipment', async () => {
    const { send, db } = await setup();
    await send('POST', '/api/equipment/1/interventions', REVISION);
    await send('DELETE', '/api/equipment/1');
    expect(await db.selectFrom('interventions').selectAll().execute()).toEqual([]);
    expect(await db.selectFrom('intervention_parts').selectAll().execute()).toEqual([]);
  });
});

describe('yearlyCosts', () => {
  it('counts interventions without cost', () => {
    expect(yearlyCosts([{ doneOn: '2026-01-01', costCents: null }])).toEqual([{ year: '2026', costCents: 0, count: 1 }]);
  });
});
