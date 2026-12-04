import type { Db } from './database.ts';
import type { EquipmentRow } from './db-schema.ts';
import { familyOf, isEquipmentKind, nameKey, type EquipmentKind } from '../shared/equipment.ts';
import type { Equipment, EquipmentValues, Reading } from '../shared/schemas.ts';

export type ReadingRecord = Reading & { equipmentId: number };

function toKind(value: string): EquipmentKind {
  if (!isEquipmentKind(value)) {
    throw new Error(`Unknown equipment kind in database: ${value}`);
  }
  return value;
}

export function toEquipment(row: EquipmentRow, lastReading: Reading | null): Equipment {
  const kind = toKind(row.kind);
  return {
    id: row.id,
    name: row.name,
    kind,
    family: familyOf(kind),
    brand: row.brand,
    model: row.model,
    inServiceOn: row.in_service_on,
    hasOdometer: row.has_odometer === 1,
    notes: row.notes,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastReading,
  };
}

function readingsQuery(db: Db) {
  return db
    .selectFrom('mileage_readings as r')
    .leftJoin('users as u', 'u.id', 'r.user_id')
    .select([
      'r.id',
      'r.equipment_id as equipmentId',
      'r.read_on as readOn',
      'r.mileage',
      'u.display_name as userName',
      'r.created_at as createdAt',
      'r.intervention_id as interventionId',
    ])
    .orderBy('r.read_on', 'desc')
    .orderBy('r.mileage', 'desc')
    .orderBy('r.id', 'desc');
}

/** Readings of an equipment, most recent first. */
export async function listReadings(db: Db, equipmentId: number): Promise<ReadingRecord[]> {
  const rows = await readingsQuery(db).where('r.equipment_id', '=', equipmentId).execute();
  return rows;
}

async function lastReadings(db: Db, equipmentIds: number[]): Promise<Map<number, Reading>> {
  const result = new Map<number, Reading>();
  if (equipmentIds.length === 0) {
    return result;
  }
  const rows = await readingsQuery(db).where('r.equipment_id', 'in', equipmentIds).execute();
  for (const row of rows) {
    if (!result.has(row.equipmentId)) {
      result.set(row.equipmentId, row);
    }
  }
  return result;
}

export async function listEquipment(db: Db, archived: boolean): Promise<Equipment[]> {
  const rows = await db
    .selectFrom('equipment')
    .selectAll()
    .where('archived_at', archived ? 'is not' : 'is', null)
    .orderBy('name_key')
    .execute();
  const readings = await lastReadings(db, rows.map((row) => row.id));
  return rows.map((row) => toEquipment(row, readings.get(row.id) ?? null));
}

export async function getEquipment(db: Db, id: number): Promise<Equipment | null> {
  const row = await db.selectFrom('equipment').selectAll().where('id', '=', id).executeTakeFirst();
  if (!row) {
    return null;
  }
  const readings = await lastReadings(db, [id]);
  return toEquipment(row, readings.get(id) ?? null);
}

/** For equipment known to exist (just written). */
export async function mustGetEquipment(db: Db, id: number): Promise<Equipment> {
  const equipment = await getEquipment(db, id);
  if (!equipment) {
    throw new Error(`Equipment ${id} not found`);
  }
  return equipment;
}

export async function isNameTaken(db: Db, name: string, exceptId?: number): Promise<boolean> {
  let query = db.selectFrom('equipment').select('id').where('name_key', '=', nameKey(name));
  if (exceptId !== undefined) {
    query = query.where('id', '!=', exceptId);
  }
  return (await query.executeTakeFirst()) !== undefined;
}

function equipmentColumns(values: EquipmentValues) {
  return {
    name: values.name,
    name_key: nameKey(values.name),
    kind: values.kind,
    brand: values.brand,
    model: values.model,
    in_service_on: values.inServiceOn,
    has_odometer: values.hasOdometer ? 1 : 0,
    notes: values.notes,
  };
}

export async function insertEquipment(db: Db, values: EquipmentValues, userId: number, now: Date): Promise<number> {
  const nowIso = now.toISOString();
  const row = await db
    .insertInto('equipment')
    .values({ ...equipmentColumns(values), created_by: userId, created_at: nowIso, updated_at: nowIso })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

export async function updateEquipment(db: Db, id: number, values: EquipmentValues, now: Date): Promise<boolean> {
  const result = await db
    .updateTable('equipment')
    .set({ ...equipmentColumns(values), updated_at: now.toISOString() })
    .where('id', '=', id)
    .executeTakeFirst();
  return result.numUpdatedRows > 0n;
}

export async function setArchived(db: Db, id: number, archived: boolean, now: Date): Promise<boolean> {
  const nowIso = now.toISOString();
  const result = await db
    .updateTable('equipment')
    .set({ archived_at: archived ? nowIso : null, updated_at: nowIso })
    .where('id', '=', id)
    .executeTakeFirst();
  return result.numUpdatedRows > 0n;
}

export async function deleteEquipment(db: Db, id: number): Promise<boolean> {
  const result = await db.deleteFrom('equipment').where('id', '=', id).executeTakeFirst();
  return result.numDeletedRows > 0n;
}

export type ReadingConflict = 'lower_than_previous' | 'higher_than_next';

/**
 * Checks a new reading against its neighbours: the odometer never goes
 * backwards, unless the reading is an explicit correction. Readings are
 * sorted most recent first.
 */
export function checkReading(
  readings: readonly Pick<Reading, 'readOn' | 'mileage'>[],
  readOn: string,
  mileage: number,
): ReadingConflict | null {
  const previous = readings.find((r) => r.readOn <= readOn);
  if (previous && previous.mileage > mileage) {
    return 'lower_than_previous';
  }
  const next = readings.filter((r) => r.readOn > readOn).at(-1);
  if (next && next.mileage < mileage) {
    return 'higher_than_next';
  }
  return null;
}

export async function insertReading(
  db: Db,
  equipmentId: number,
  readOn: string,
  mileage: number,
  userId: number,
  now: Date,
): Promise<number> {
  const row = await db
    .insertInto('mileage_readings')
    .values({ equipment_id: equipmentId, read_on: readOn, mileage, user_id: userId, created_at: now.toISOString() })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

export async function getReadingRow(db: Db, id: number) {
  return db.selectFrom('mileage_readings').selectAll().where('id', '=', id).executeTakeFirst();
}

export async function deleteReading(db: Db, id: number): Promise<boolean> {
  const result = await db.deleteFrom('mileage_readings').where('id', '=', id).executeTakeFirst();
  return result.numDeletedRows > 0n;
}
