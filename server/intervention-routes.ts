import { Hono } from 'hono';
import { removeFiles, storageKeysOf } from './attachments.ts';
import type { AppEnv } from './auth.ts';
import type { RouteDeps } from './equipment-routes.ts';
import { checkReading, getEquipment, listReadings } from './equipment.ts';
import {
  deleteIntervention,
  getIntervention,
  insertIntervention,
  listInterventions,
  listParts,
  mustGetIntervention,
  updateIntervention,
} from './interventions.ts';
import { parseId, validate } from './validation.ts';
import type { Db } from './database.ts';
import { toLocalIsoDate } from '../shared/dates.ts';
import type { Equipment, InterventionValues } from '../shared/schemas.ts';
import { interventionInputSchema } from '../shared/schemas.ts';

type Problem = { status: 400 | 409; body: { error: string; conflict?: string } };

/** Checks an intervention against its equipment; null when it can be saved. */
async function checkIntervention(
  db: Db,
  equipment: Equipment,
  values: InterventionValues,
  today: string,
  interventionId: number | null,
): Promise<Problem | null> {
  if (values.doneOn > today) {
    return { status: 400, body: { error: 'Intervention date is in the future' } };
  }
  if (values.mileage !== null && !equipment.hasOdometer) {
    return { status: 400, body: { error: 'Equipment has no odometer' } };
  }
  if (values.taskIds.length > 0) {
    const tasks = await db
      .selectFrom('maintenance_tasks')
      .select('id')
      .where('equipment_id', '=', equipment.id)
      .where('id', 'in', values.taskIds)
      .execute();
    if (tasks.length !== new Set(values.taskIds).size) {
      return { status: 400, body: { error: 'Unknown task for this equipment' } };
    }
  }
  if (values.mileage !== null && !values.correction) {
    const readings = (await listReadings(db, equipment.id)).filter(
      (reading) => interventionId === null || reading.interventionId !== interventionId,
    );
    const conflict = checkReading(readings, values.doneOn, values.mileage);
    if (conflict) {
      return { status: 409, body: { error: 'Mileage inconsistent with readings', conflict } };
    }
  }
  return null;
}

export function interventionRoutes({ db, now, store }: RouteDeps) {
  const today = () => toLocalIsoDate(now());

  return new Hono<AppEnv>()
    .get('/equipment/:id/interventions', async (c) => {
      const id = parseId(c.req.param('id'));
      if (id === null || !(await getEquipment(db, id))) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      return c.json(await listInterventions(db, id), 200);
    })
    .get('/equipment/:id/parts', async (c) => {
      const id = parseId(c.req.param('id'));
      if (id === null || !(await getEquipment(db, id))) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      return c.json(await listParts(db, id), 200);
    })
    .post('/equipment/:id/interventions', validate('json', interventionInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      const equipment = id === null ? null : await getEquipment(db, id);
      if (!equipment) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      const values = c.req.valid('json');
      const problem = await checkIntervention(db, equipment, values, today(), null);
      if (problem) {
        return c.json(problem.body, problem.status);
      }
      const interventionId = await insertIntervention(db, equipment.id, values, c.get('user').id, now());
      return c.json(await mustGetIntervention(db, interventionId), 201);
    })
    .get('/interventions/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const intervention = id === null ? null : await getIntervention(db, id);
      if (!intervention) {
        return c.json({ error: 'Intervention not found' }, 404);
      }
      return c.json(intervention, 200);
    })
    .put('/interventions/:id', validate('json', interventionInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      const intervention = id === null ? null : await getIntervention(db, id);
      const equipment = intervention ? await getEquipment(db, intervention.equipmentId) : null;
      if (!intervention || !equipment) {
        return c.json({ error: 'Intervention not found' }, 404);
      }
      const values = c.req.valid('json');
      const problem = await checkIntervention(db, equipment, values, today(), intervention.id);
      if (problem) {
        return c.json(problem.body, problem.status);
      }
      await updateIntervention(db, intervention.id, equipment.id, values, c.get('user').id, now());
      return c.json(await mustGetIntervention(db, intervention.id), 200);
    })
    .delete('/interventions/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const files = id === null ? [] : await storageKeysOf(db, { interventionId: id });
      if (id === null || !(await deleteIntervention(db, id))) {
        return c.json({ error: 'Intervention not found' }, 404);
      }
      await removeFiles(store, files);
      return c.body(null, 204);
    });
}
