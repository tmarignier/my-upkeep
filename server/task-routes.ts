import { Hono } from 'hono';
import type { AppEnv } from './auth.ts';
import type { RouteDeps } from './equipment-routes.ts';
import { getComponentRow } from './components.ts';
import { getEquipment } from './equipment.ts';
import { deleteTask, getTaskRow, insertTasks, listAllTasks, listTasks, listTemplates, snoozeTask, updateTask, usesMileage } from './tasks.ts';
import { parseId, validate } from './validation.ts';
import { toLocalIsoDate } from '../shared/dates.ts';
import { snoozeInputSchema, taskInputSchema } from '../shared/schemas.ts';

export function taskRoutes({ db, now }: RouteDeps) {
  const today = () => toLocalIsoDate(now());

  /** A task may only concern a component of its own equipment, still in use. */
  async function isValidComponent(equipmentId: number, componentId: number | null) {
    if (componentId === null) return true;
    const component = await getComponentRow(db, componentId);
    return component !== undefined && component.equipment_id === equipmentId && component.archived_at === null;
  }

  async function findTask(equipmentId: number, taskId: number) {
    return (await listTasks(db, equipmentId, today())).find((task) => task.id === taskId);
  }

  return new Hono<AppEnv>()
    .get('/dashboard', async (c) => {
      const items = await listAllTasks(db, today());
      return c.json(items.filter((item) => item.task.schedule.status !== 'ok'));
    })
    .get('/templates', async (c) => c.json(await listTemplates(db)))
    .post('/equipment/:id/tasks', validate('json', taskInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      const equipment = id === null ? null : await getEquipment(db, id);
      if (!equipment) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      const values = c.req.valid('json');
      if (!equipment.hasOdometer && usesMileage(values)) {
        return c.json({ error: 'Mileage tasks need an odometer' }, 400);
      }
      if (!(await isValidComponent(equipment.id, values.componentId))) {
        return c.json({ error: 'Component not found' }, 400);
      }
      const [taskId] = await insertTasks(db, equipment.id, [values], now());
      const task = taskId === undefined ? undefined : await findTask(equipment.id, taskId);
      if (!task) {
        throw new Error('Task not created');
      }
      return c.json(task, 201);
    })
    .put('/tasks/:id', validate('json', taskInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      const row = id === null ? undefined : await getTaskRow(db, id);
      if (!row) {
        return c.json({ error: 'Task not found' }, 404);
      }
      const equipment = await getEquipment(db, row.equipment_id);
      const values = c.req.valid('json');
      if (!equipment?.hasOdometer && usesMileage(values)) {
        return c.json({ error: 'Mileage tasks need an odometer' }, 400);
      }
      if (!(await isValidComponent(row.equipment_id, values.componentId))) {
        return c.json({ error: 'Component not found' }, 400);
      }
      await updateTask(db, row.id, values, now());
      const task = await findTask(row.equipment_id, row.id);
      if (!task) {
        throw new Error('Task not found after update');
      }
      return c.json(task, 200);
    })
    .delete('/tasks/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      if (id === null || !(await deleteTask(db, id))) {
        return c.json({ error: 'Task not found' }, 404);
      }
      return c.body(null, 204);
    })
    .post('/tasks/:id/snooze', validate('json', snoozeInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      const row = id === null ? undefined : await getTaskRow(db, id);
      if (!row) {
        return c.json({ error: 'Task not found' }, 404);
      }
      const { until } = c.req.valid('json');
      if (until !== null && until <= today()) {
        return c.json({ error: 'Snooze date must be in the future' }, 400);
      }
      await snoozeTask(db, row.id, until, now());
      const task = await findTask(row.equipment_id, row.id);
      if (!task) {
        throw new Error('Task not found after snooze');
      }
      return c.json(task, 200);
    });
}
