import { describe, expect, it } from 'vitest';
import { checkReading } from '../server/equipment.ts';
import type { Equipment, Reading } from '../shared/schemas.ts';
import { createTestApp, json, jsonHeaders, LEA, PAUL } from './helpers.ts';

const CLIO = { name: 'Clio', kind: 'car', brand: 'Renault', model: 'Clio IV', inServiceOn: '2018-03-12', hasOdometer: true, notes: 'AB-123-CD' };

async function setup() {
  const test = await createTestApp();
  const post = (path: string, body: unknown, user = LEA) =>
    test.app.request(path, { method: 'POST', headers: jsonHeaders(user), body: JSON.stringify(body) });
  const put = (path: string, body: unknown) =>
    test.app.request(path, { method: 'PUT', headers: jsonHeaders(), body: JSON.stringify(body) });
  const get = (path: string) => test.app.request(path, { headers: LEA });
  const del = (path: string) => test.app.request(path, { method: 'DELETE', headers: LEA });
  return { ...test, post, put, get, del };
}

describe('equipment', () => {
  it('adds and lists equipment', async () => {
    const { post, get } = await setup();
    const created = await post('/api/equipment', CLIO);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ id: 1, name: 'Clio', kind: 'car', family: 'vehicle', hasOdometer: true, lastReading: null, archivedAt: null });
    await post('/api/equipment', { name: 'Chaudière', kind: 'boiler', hasOdometer: false });
    const list = await json<Equipment[]>(get('/api/equipment'));
    expect(list.map((e) => e.name)).toEqual(['Chaudière', 'Clio']);
  });

  it('refuses invalid equipment', async () => {
    const { post } = await setup();
    expect((await post('/api/equipment', { ...CLIO, kind: 'spaceship' })).status).toBe(400);
    expect((await post('/api/equipment', { ...CLIO, name: '  ' })).status).toBe(400);
    expect((await post('/api/equipment', { ...CLIO, inServiceOn: '2018-02-30' })).status).toBe(400);
  });

  it('refuses a name already used, ignoring case and accents', async () => {
    const { post, put } = await setup();
    await post('/api/equipment', { name: 'Vélo de Léa', kind: 'bike', hasOdometer: false });
    expect((await post('/api/equipment', { name: 'velo de lea', kind: 'bike', hasOdometer: false })).status).toBe(409);
    await post('/api/equipment', CLIO);
    expect((await put('/api/equipment/2', { ...CLIO, name: 'VÉLO de Léa' })).status).toBe(409);
    expect((await put('/api/equipment/2', { ...CLIO, name: 'clio' })).status).toBe(200);
  });

  it('updates equipment and empties optional fields', async () => {
    const { post, put } = await setup();
    await post('/api/equipment', CLIO);
    const response = await put('/api/equipment/1', { ...CLIO, brand: '', notes: null });
    expect(await response.json()).toMatchObject({ brand: null, notes: null, model: 'Clio IV' });
    expect((await put('/api/equipment/99', CLIO)).status).toBe(404);
  });

  it('archives and restores equipment', async () => {
    const { post, get } = await setup();
    await post('/api/equipment', CLIO);
    const archived = await post('/api/equipment/1/archive', { archived: true });
    expect((await json<Equipment>(archived)).archivedAt).toBe('2026-12-04T10:00:00.000Z');
    expect(await (await get('/api/equipment')).json()).toEqual([]);
    expect(await (await get('/api/equipment?archived=1')).json()).toHaveLength(1);
    await post('/api/equipment/1/archive', { archived: false });
    expect(await (await get('/api/equipment')).json()).toHaveLength(1);
  });

  it('deletes equipment with its readings', async () => {
    const { post, del, get, db } = await setup();
    await post('/api/equipment', CLIO);
    await post('/api/equipment/1/readings', { readOn: '2026-12-01', mileage: 80000 });
    expect((await del('/api/equipment/1')).status).toBe(204);
    expect((await get('/api/equipment/1')).status).toBe(404);
    expect(await db.selectFrom('mileage_readings').selectAll().execute()).toEqual([]);
    expect((await del('/api/equipment/1')).status).toBe(404);
  });
});

describe('readings', () => {
  it('adds readings and shows the last one on the equipment', async () => {
    const { post, get } = await setup();
    await post('/api/equipment', CLIO);
    await post('/api/equipment/1/readings', { readOn: '2026-10-01', mileage: 78000 });
    const created = await post('/api/equipment/1/readings', { readOn: '2026-12-01', mileage: 80000 }, PAUL);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ readOn: '2026-12-01', mileage: 80000, userName: 'Paul' });
    const equipment = await json<Equipment>(get('/api/equipment/1'));
    expect(equipment.lastReading).toMatchObject({ mileage: 80000 });
    const readings = await json<Reading[]>(get('/api/equipment/1/readings'));
    expect(readings.map((r) => r.mileage)).toEqual([80000, 78000]);
  });

  it('refuses a reading lower than the previous one, unless it is a correction', async () => {
    const { post } = await setup();
    await post('/api/equipment', CLIO);
    await post('/api/equipment/1/readings', { readOn: '2026-11-01', mileage: 80000 });
    const lower = await post('/api/equipment/1/readings', { readOn: '2026-12-01', mileage: 79000 });
    expect(lower.status).toBe(409);
    expect(await lower.json()).toMatchObject({ conflict: 'lower_than_previous' });
    const corrected = await post('/api/equipment/1/readings', { readOn: '2026-12-01', mileage: 79000, correction: true });
    expect(corrected.status).toBe(201);
    // After a correction, the next readings follow the corrected value.
    expect((await post('/api/equipment/1/readings', { readOn: '2026-12-02', mileage: 79100 })).status).toBe(201);
  });

  it('refuses a past reading higher than a later one', async () => {
    const { post } = await setup();
    await post('/api/equipment', CLIO);
    await post('/api/equipment/1/readings', { readOn: '2026-11-01', mileage: 80000 });
    const response = await post('/api/equipment/1/readings', { readOn: '2026-10-01', mileage: 81000 });
    expect(await response.json()).toMatchObject({ conflict: 'higher_than_next' });
  });

  it('refuses readings in the future or for equipment without odometer', async () => {
    const { post } = await setup();
    await post('/api/equipment', CLIO);
    await post('/api/equipment', { name: 'Chaudière', kind: 'boiler', hasOdometer: false });
    expect((await post('/api/equipment/1/readings', { readOn: '2026-12-05', mileage: 1 })).status).toBe(400);
    expect((await post('/api/equipment/2/readings', { readOn: '2026-12-01', mileage: 1 })).status).toBe(400);
    expect((await post('/api/equipment/1/readings', { readOn: '2026-12-01', mileage: 1.5 })).status).toBe(400);
  });

  it('deletes a reading', async () => {
    const { post, del, get } = await setup();
    await post('/api/equipment', CLIO);
    await post('/api/equipment/1/readings', { readOn: '2026-12-01', mileage: 80000 });
    expect((await del('/api/readings/1')).status).toBe(204);
    expect(await (await get('/api/equipment/1/readings')).json()).toEqual([]);
  });
});

describe('checkReading', () => {
  const readings = [
    { readOn: '2026-11-01', mileage: 80000 },
    { readOn: '2026-06-01', mileage: 75000 },
  ];

  it('accepts a consistent reading', () => {
    expect(checkReading(readings, '2026-12-01', 80000)).toBeNull();
    expect(checkReading(readings, '2026-08-01', 77000)).toBeNull();
    expect(checkReading([], '2026-08-01', 0)).toBeNull();
  });

  it('detects a reading lower than the previous or higher than the next', () => {
    expect(checkReading(readings, '2026-12-01', 79999)).toBe('lower_than_previous');
    expect(checkReading(readings, '2026-08-01', 81000)).toBe('higher_than_next');
  });
});
