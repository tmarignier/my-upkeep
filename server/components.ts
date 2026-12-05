import type { Db } from './database.ts';
import type { ComponentRow } from './db-schema.ts';
import { componentMileage, componentReadings, type MountPeriod } from './component-mileage.ts';
import type { ReadingPoint } from './schedule.ts';
import type { Component, ComponentMount } from '../shared/schemas.ts';

export type MountRecord = MountPeriod & { id: number };

/** Mount periods per component, oldest first. */
export async function loadMounts(db: Db, componentIds: number[]): Promise<Map<number, MountRecord[]>> {
  const result = new Map<number, MountRecord[]>();
  if (componentIds.length === 0) {
    return result;
  }
  const rows = await db
    .selectFrom('component_mounts')
    .selectAll()
    .where('component_id', 'in', componentIds)
    .orderBy('mounted_on')
    .orderBy('id')
    .execute();
  for (const row of rows) {
    const list = result.get(row.component_id) ?? [];
    list.push({
      id: row.id,
      mountedOn: row.mounted_on,
      mountedMileage: row.mounted_mileage,
      removedOn: row.removed_on,
      removedMileage: row.removed_mileage,
    });
    result.set(row.component_id, list);
  }
  return result;
}

export async function loadVehicleReadings(db: Db, equipmentId: number): Promise<ReadingPoint[]> {
  const rows = await db
    .selectFrom('mileage_readings')
    .select(['read_on', 'mileage'])
    .where('equipment_id', '=', equipmentId)
    .execute();
  return rows.map((row) => ({ readOn: row.read_on, mileage: row.mileage }));
}

function toComponent(row: ComponentRow, mounts: MountRecord[], readings: ReadingPoint[] | null, today: string): Component {
  const current = mounts.at(-1);
  return {
    id: row.id,
    equipmentId: row.equipment_id,
    name: row.name,
    notes: row.notes,
    mounted: current !== undefined && current.removedOn === null,
    mileage: readings === null ? null : componentMileage(componentReadings(readings, mounts, today)),
    mounts: mounts
      .map((m): ComponentMount => ({
        id: m.id,
        mountedOn: m.mountedOn,
        mountedMileage: m.mountedMileage,
        removedOn: m.removedOn,
        removedMileage: m.removedMileage,
      }))
      .reverse(),
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Components of an equipment: in use first, by name, then archived ones. */
export async function listComponents(db: Db, equipmentId: number, hasOdometer: boolean, today: string): Promise<Component[]> {
  const rows = await db.selectFrom('components').selectAll().where('equipment_id', '=', equipmentId).execute();
  const mounts = await loadMounts(db, rows.map((row) => row.id));
  const readings = hasOdometer ? await loadVehicleReadings(db, equipmentId) : null;
  return rows
    .map((row) => toComponent(row, mounts.get(row.id) ?? [], readings, today))
    .sort(
      (a, b) =>
        Number(a.archivedAt !== null) - Number(b.archivedAt !== null) || a.name.localeCompare(b.name, 'fr'),
    );
}

export async function getComponentRow(db: Db, id: number): Promise<ComponentRow | undefined> {
  return db.selectFrom('components').selectAll().where('id', '=', id).executeTakeFirst();
}

export async function insertComponent(
  db: Db,
  equipmentId: number,
  values: { name: string; notes: string | null },
  now: Date,
): Promise<number> {
  const nowIso = now.toISOString();
  const row = await db
    .insertInto('components')
    .values({ equipment_id: equipmentId, name: values.name, notes: values.notes, created_at: nowIso, updated_at: nowIso })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

export async function updateComponent(db: Db, id: number, values: { name: string; notes: string | null }, now: Date): Promise<void> {
  await db
    .updateTable('components')
    .set({ name: values.name, notes: values.notes, updated_at: now.toISOString() })
    .where('id', '=', id)
    .execute();
}

/** Deletes the component with its mount periods and its tasks. */
export async function deleteComponent(db: Db, id: number): Promise<boolean> {
  const result = await db.deleteFrom('components').where('id', '=', id).executeTakeFirst();
  return result.numDeletedRows > 0n;
}

export async function setComponentArchived(db: Db, id: number, archived: boolean, now: Date): Promise<void> {
  const nowIso = now.toISOString();
  await db.updateTable('components').set({ archived_at: archived ? nowIso : null, updated_at: nowIso }).where('id', '=', id).execute();
}

export type MountConflict = 'already_mounted' | 'before_last_removal';
export type RemoveConflict = 'not_mounted' | 'before_mounting' | 'lower_than_mounting';

/** Why the component cannot be mounted on that day, if it cannot. */
export function checkMount(mounts: readonly MountPeriod[], on: string): MountConflict | null {
  const last = mounts.at(-1);
  if (!last) return null;
  if (last.removedOn === null) return 'already_mounted';
  return on < last.removedOn ? 'before_last_removal' : null;
}

/** Why the component cannot be removed on that day at that mileage, if it cannot. */
export function checkRemove(mounts: readonly MountPeriod[], on: string, mileage: number | null): RemoveConflict | null {
  const last = mounts.at(-1);
  if (!last || last.removedOn !== null) return 'not_mounted';
  if (on < last.mountedOn) return 'before_mounting';
  if (mileage !== null && last.mountedMileage !== null && mileage < last.mountedMileage) return 'lower_than_mounting';
  return null;
}

export async function insertMount(db: Db, componentId: number, on: string, mileage: number | null, now: Date): Promise<void> {
  await db
    .insertInto('component_mounts')
    .values({ component_id: componentId, mounted_on: on, mounted_mileage: mileage, created_at: now.toISOString() })
    .execute();
}

export async function closeMount(db: Db, mountId: number, on: string, mileage: number | null): Promise<void> {
  await db.updateTable('component_mounts').set({ removed_on: on, removed_mileage: mileage }).where('id', '=', mountId).execute();
}

export async function touchComponent(db: Db, id: number, now: Date): Promise<void> {
  await db.updateTable('components').set({ updated_at: now.toISOString() }).where('id', '=', id).execute();
}
