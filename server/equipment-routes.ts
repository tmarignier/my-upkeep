import { Hono } from 'hono';
import { z } from 'zod';
import { removeFiles, storageKeysOf, type AttachmentStore } from './attachments.ts';
import type { AppEnv } from './auth.ts';
import type { Db } from './database.ts';
import {
  checkReading,
  deleteEquipment,
  deleteReading,
  getEquipment,
  getReadingRow,
  insertEquipment,
  insertReading,
  isNameTaken,
  listEquipment,
  listReadings,
  mustGetEquipment,
  setArchived,
  updateEquipment,
} from './equipment.ts';
import { parseId, validate } from './validation.ts';
import { toLocalIsoDate } from '../shared/dates.ts';
import type { EquipmentDetail } from '../shared/schemas.ts';
import { insertTasks, listTasks, usesMileage } from './tasks.ts';
import { listComponents } from './components.ts';
import { archiveInputSchema, equipmentInputSchema, newEquipmentInputSchema, readingInputSchema } from '../shared/schemas.ts';

export type RouteDeps = {
  db: Db;
  now: () => Date;
  store: AttachmentStore;
};

const listQuerySchema = z.object({ archived: z.enum(['0', '1']).optional() });

export function equipmentRoutes({ db, now, store }: RouteDeps) {
  return new Hono<AppEnv>()
    .get('/equipment', validate('query', listQuerySchema), async (c) => {
      const archived = c.req.valid('query').archived === '1';
      return c.json(await listEquipment(db, archived));
    })
    .post('/equipment', validate('json', newEquipmentInputSchema), async (c) => {
      const { tasks, ...values } = c.req.valid('json');
      if (await isNameTaken(db, values.name)) {
        return c.json({ error: 'Name already used' }, 409);
      }
      if (!values.hasOdometer && tasks.some(usesMileage)) {
        return c.json({ error: 'Mileage tasks need an odometer' }, 400);
      }
      if (tasks.some((task) => task.componentId !== null)) {
        return c.json({ error: 'Component not found' }, 400);
      }
      const createdAt = now();
      const id = await db.transaction().execute(async (trx) => {
        const equipmentId = await insertEquipment(trx, values, c.get('user').id, createdAt);
        await insertTasks(trx, equipmentId, tasks, createdAt);
        return equipmentId;
      });
      return c.json(await mustGetEquipment(db, id), 201);
    })
    .get('/equipment/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const equipment = id === null ? null : await getEquipment(db, id);
      if (!equipment) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      const today = toLocalIsoDate(now());
      const detail: EquipmentDetail = {
        ...equipment,
        tasks: await listTasks(db, equipment.id, today),
        components: await listComponents(db, equipment.id, equipment.hasOdometer, today),
      };
      return c.json(detail, 200);
    })
    .put('/equipment/:id', validate('json', equipmentInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      if (id === null || !(await getEquipment(db, id))) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      const values = c.req.valid('json');
      if (await isNameTaken(db, values.name, id)) {
        return c.json({ error: 'Name already used' }, 409);
      }
      await updateEquipment(db, id, values, now());
      return c.json(await mustGetEquipment(db, id), 200);
    })
    .delete('/equipment/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const files = id === null ? [] : await storageKeysOf(db, { equipmentId: id });
      if (id === null || !(await deleteEquipment(db, id))) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      await removeFiles(store, files);
      return c.body(null, 204);
    })
    .post('/equipment/:id/archive', validate('json', archiveInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      if (id === null || !(await setArchived(db, id, c.req.valid('json').archived, now()))) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      return c.json(await mustGetEquipment(db, id), 200);
    })
    .get('/equipment/:id/readings', async (c) => {
      const id = parseId(c.req.param('id'));
      if (id === null || !(await getEquipment(db, id))) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      return c.json(await listReadings(db, id), 200);
    })
    .post('/equipment/:id/readings', validate('json', readingInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      const equipment = id === null ? null : await getEquipment(db, id);
      if (id === null || !equipment) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      if (!equipment.hasOdometer) {
        return c.json({ error: 'Equipment has no odometer' }, 400);
      }
      const input = c.req.valid('json');
      if (input.readOn > toLocalIsoDate(now())) {
        return c.json({ error: 'Reading date is in the future' }, 400);
      }
      if (!input.correction) {
        const conflict = checkReading(await listReadings(db, id), input.readOn, input.mileage);
        if (conflict) {
          return c.json({ error: 'Reading inconsistent with other readings', conflict }, 409);
        }
      }
      const readingId = await insertReading(db, id, input.readOn, input.mileage, c.get('user').id, now());
      const reading = (await listReadings(db, id)).find((r) => r.id === readingId);
      if (!reading) {
        throw new Error(`Reading ${readingId} not found`);
      }
      return c.json(reading, 201);
    })
    .delete('/readings/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const reading = id === null ? undefined : await getReadingRow(db, id);
      if (!reading) {
        return c.json({ error: 'Reading not found' }, 404);
      }
      if (reading.intervention_id !== null) {
        return c.json({ error: 'Reading belongs to an intervention' }, 409);
      }
      await deleteReading(db, reading.id);
      return c.body(null, 204);
    });
}
