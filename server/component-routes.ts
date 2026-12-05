import { Hono } from 'hono';
import type { AppEnv } from './auth.ts';
import {
  checkMount,
  checkRemove,
  closeMount,
  deleteComponent,
  getComponentRow,
  insertComponent,
  insertMount,
  listComponents,
  loadMounts,
  setComponentArchived,
  touchComponent,
  updateComponent,
} from './components.ts';
import type { Db } from './database.ts';
import type { RouteDeps } from './equipment-routes.ts';
import { getEquipment } from './equipment.ts';
import { parseId, validate } from './validation.ts';
import { toLocalIsoDate } from '../shared/dates.ts';
import {
  archiveInputSchema,
  componentInputSchema,
  mountInputSchema,
  newComponentInputSchema,
  removeInputSchema,
  type Component,
} from '../shared/schemas.ts';

async function findComponent(db: Db, id: number, today: string): Promise<Component> {
  const row = await getComponentRow(db, id);
  const equipment = row ? await getEquipment(db, row.equipment_id) : null;
  const component =
    row && equipment ? (await listComponents(db, equipment.id, equipment.hasOdometer, today)).find((c) => c.id === id) : undefined;
  if (!component) {
    throw new Error(`Component ${id} not found`);
  }
  return component;
}

export function componentRoutes({ db, now }: RouteDeps) {
  const today = () => toLocalIsoDate(now());

  async function loadComponent(param: string) {
    const id = parseId(param);
    const row = id === null ? undefined : await getComponentRow(db, id);
    const equipment = row ? await getEquipment(db, row.equipment_id) : null;
    return row && equipment ? { row, equipment } : null;
  }

  return new Hono<AppEnv>()
    .post('/equipment/:id/components', validate('json', newComponentInputSchema), async (c) => {
      const id = parseId(c.req.param('id'));
      const equipment = id === null ? null : await getEquipment(db, id);
      if (!equipment) {
        return c.json({ error: 'Equipment not found' }, 404);
      }
      const { mount, ...values } = c.req.valid('json');
      if (mount && mount.on > today()) {
        return c.json({ error: 'Date is in the future' }, 400);
      }
      const createdAt = now();
      const componentId = await db.transaction().execute(async (trx) => {
        const newId = await insertComponent(trx, equipment.id, values, createdAt);
        if (mount) {
          await insertMount(trx, newId, mount.on, equipment.hasOdometer ? mount.mileage : null, createdAt);
        }
        return newId;
      });
      return c.json(await findComponent(db, componentId, today()), 201);
    })
    .put('/components/:id', validate('json', componentInputSchema), async (c) => {
      const found = await loadComponent(c.req.param('id'));
      if (!found) {
        return c.json({ error: 'Component not found' }, 404);
      }
      await updateComponent(db, found.row.id, c.req.valid('json'), now());
      return c.json(await findComponent(db, found.row.id, today()), 200);
    })
    .delete('/components/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      if (id === null || !(await deleteComponent(db, id))) {
        return c.json({ error: 'Component not found' }, 404);
      }
      return c.body(null, 204);
    })
    .post('/components/:id/archive', validate('json', archiveInputSchema), async (c) => {
      const found = await loadComponent(c.req.param('id'));
      if (!found) {
        return c.json({ error: 'Component not found' }, 404);
      }
      await setComponentArchived(db, found.row.id, c.req.valid('json').archived, now());
      return c.json(await findComponent(db, found.row.id, today()), 200);
    })
    .post('/components/:id/mount', validate('json', mountInputSchema), async (c) => {
      const found = await loadComponent(c.req.param('id'));
      if (!found) {
        return c.json({ error: 'Component not found' }, 404);
      }
      const { row, equipment } = found;
      const input = c.req.valid('json');
      if (input.on > today()) {
        return c.json({ error: 'Date is in the future' }, 400);
      }
      if (row.archived_at !== null) {
        return c.json({ error: 'Component is archived' }, 409);
      }
      const mileage = equipment.hasOdometer ? input.mileage : null;
      const removeIds = [...new Set(input.removeIds)].filter((removeId) => removeId !== row.id);
      const mounts = await loadMounts(db, [row.id, ...removeIds]);
      const conflict = checkMount(mounts.get(row.id) ?? [], input.on);
      if (conflict) {
        return c.json({ error: 'Cannot mount the component', conflict }, 409);
      }
      for (const removeId of removeIds) {
        const other = await getComponentRow(db, removeId);
        if (!other || other.equipment_id !== equipment.id) {
          return c.json({ error: 'Component not found' }, 400);
        }
        const removeConflict = checkRemove(mounts.get(removeId) ?? [], input.on, mileage);
        if (removeConflict) {
          return c.json({ error: 'Cannot remove the other component', conflict: removeConflict, componentId: removeId }, 409);
        }
      }
      const at = now();
      await db.transaction().execute(async (trx) => {
        for (const removeId of removeIds) {
          const current = mounts.get(removeId)?.at(-1);
          if (current) {
            await closeMount(trx, current.id, input.on, mileage);
            await touchComponent(trx, removeId, at);
          }
        }
        await insertMount(trx, row.id, input.on, mileage, at);
        await touchComponent(trx, row.id, at);
      });
      return c.json(await findComponent(db, row.id, today()), 200);
    })
    .post('/components/:id/remove', validate('json', removeInputSchema), async (c) => {
      const found = await loadComponent(c.req.param('id'));
      if (!found) {
        return c.json({ error: 'Component not found' }, 404);
      }
      const { row, equipment } = found;
      const input = c.req.valid('json');
      if (input.on > today()) {
        return c.json({ error: 'Date is in the future' }, 400);
      }
      const mileage = equipment.hasOdometer ? input.mileage : null;
      const mounts = (await loadMounts(db, [row.id])).get(row.id) ?? [];
      const conflict = checkRemove(mounts, input.on, mileage);
      const current = mounts.at(-1);
      if (conflict || !current) {
        return c.json({ error: 'Cannot remove the component', conflict: conflict ?? 'not_mounted' }, 409);
      }
      await closeMount(db, current.id, input.on, mileage);
      await touchComponent(db, row.id, now());
      return c.json(await findComponent(db, row.id, today()), 200);
    })
    .delete('/component-mounts/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const mount =
        id === null ? undefined : await db.selectFrom('component_mounts').select(['id', 'component_id']).where('id', '=', id).executeTakeFirst();
      if (!mount) {
        return c.json({ error: 'Mount not found' }, 404);
      }
      await db.deleteFrom('component_mounts').where('id', '=', mount.id).execute();
      await touchComponent(db, mount.component_id, now());
      return c.body(null, 204);
    });
}
