import type { Db } from './database.ts';
import { lastDoneByTask } from './interventions.ts';
import type { MaintenanceTaskRow } from './db-schema.ts';
import { computeSchedule, compareUrgency, type LastDone, type ReadingPoint } from './schedule.ts';
import { componentReadings } from './component-mileage.ts';
import { loadMounts } from './components.ts';
import { isEquipmentKind } from '../shared/equipment.ts';
import { toLocalIsoDate } from '../shared/dates.ts';
import type { DashboardItem, MaintenanceTask, TaskValues, Template } from '../shared/schemas.ts';

export type LastDoneRecord = LastDone & { interventionId: number };

async function loadReadings(db: Db, equipmentIds: number[]): Promise<Map<number, ReadingPoint[]>> {
  const result = new Map<number, ReadingPoint[]>();
  if (equipmentIds.length === 0) {
    return result;
  }
  const rows = await db
    .selectFrom('mileage_readings')
    .select(['equipment_id', 'read_on', 'mileage'])
    .where('equipment_id', 'in', equipmentIds)
    .execute();
  for (const row of rows) {
    const list = result.get(row.equipment_id) ?? [];
    list.push({ readOn: row.read_on, mileage: row.mileage });
    result.set(row.equipment_id, list);
  }
  return result;
}

type EquipmentContext = { id: number; in_service_on: string | null };

type TaskRowWithComponent = MaintenanceTaskRow & { component_name: string | null };

/** Task rows not archived, nor belonging to an archived component. */
function selectTasks(db: Db) {
  return db
    .selectFrom('maintenance_tasks')
    .leftJoin('components', 'components.id', 'maintenance_tasks.component_id')
    .selectAll('maintenance_tasks')
    .select('components.name as component_name')
    .where('maintenance_tasks.archived_at', 'is', null)
    .where('components.archived_at', 'is', null);
}

/** Adds the schedule to task rows. */
async function withSchedules(
  db: Db,
  rows: TaskRowWithComponent[],
  equipment: EquipmentContext[],
  today: string,
): Promise<MaintenanceTask[]> {
  const readings = await loadReadings(db, equipment.map((e) => e.id));
  const lastDone = await lastDoneByTask(db, rows.map((row) => row.id));
  const inService = new Map(equipment.map((e) => [e.id, e.in_service_on]));
  const componentIds = [...new Set(rows.flatMap((row) => (row.component_id === null ? [] : [row.component_id])))];
  const mounts = await loadMounts(db, componentIds);
  const componentPoints = new Map<number, ReadingPoint[]>();
  for (const row of rows) {
    if (row.component_id !== null && !componentPoints.has(row.component_id)) {
      const vehicle = readings.get(row.equipment_id) ?? [];
      componentPoints.set(row.component_id, componentReadings(vehicle, mounts.get(row.component_id) ?? [], today));
    }
  }
  return rows.map((row) => {
    const done = lastDone.get(row.id) ?? null;
    const ofComponent = row.component_id === null ? undefined : componentPoints.get(row.component_id);
    const schedule = computeSchedule({
      task: {
        intervalMonths: row.interval_months,
        intervalKm: row.interval_km,
        dueOn: row.due_on,
        dueMileage: row.due_mileage,
        baselineOn: row.baseline_on,
        baselineMileage: row.baseline_mileage,
        soonDays: row.soon_days,
        soonKm: row.soon_km,
        snoozedUntil: row.snoozed_until,
        createdOn: toLocalIsoDate(new Date(row.created_at)),
      },
      // A component counts its own km: the intervention's vehicle mileage
      // does not apply, the component's mileage on that day does.
      lastDone: done && ofComponent ? { doneOn: done.doneOn, mileage: null } : done,
      readings: ofComponent ?? readings.get(row.equipment_id) ?? [],
      inServiceOn: inService.get(row.equipment_id) ?? null,
      today,
    });
    return {
      id: row.id,
      equipmentId: row.equipment_id,
      position: row.position,
      name: row.name,
      notes: row.notes,
      intervalMonths: row.interval_months,
      intervalKm: row.interval_km,
      dueOn: row.due_on,
      dueMileage: row.due_mileage,
      baselineOn: row.baseline_on,
      baselineMileage: row.baseline_mileage,
      soonDays: row.soon_days,
      soonKm: row.soon_km,
      snoozedUntil: row.snoozed_until,
      componentId: row.component_id,
      componentName: row.component_name,
      lastDone: done ? { interventionId: done.interventionId, doneOn: done.doneOn, mileage: done.mileage } : null,
      schedule,
    };
  });
}

/** Tasks of an equipment, in plan order, with their schedule. */
export async function listTasks(db: Db, equipmentId: number, today: string): Promise<MaintenanceTask[]> {
  const equipment = await db
    .selectFrom('equipment')
    .select(['id', 'in_service_on'])
    .where('id', '=', equipmentId)
    .executeTakeFirst();
  if (!equipment) {
    return [];
  }
  const rows = await selectTasks(db)
    .where('maintenance_tasks.equipment_id', '=', equipmentId)
    .orderBy('maintenance_tasks.position')
    .orderBy('maintenance_tasks.id')
    .execute();
  return withSchedules(db, rows, [equipment], today);
}

/** Every task of the equipment in use, with its schedule, most urgent first. */
export async function listAllTasks(db: Db, today: string): Promise<DashboardItem[]> {
  const equipment = await db
    .selectFrom('equipment')
    .select(['id', 'name', 'kind', 'has_odometer', 'in_service_on'])
    .where('archived_at', 'is', null)
    .execute();
  if (equipment.length === 0) {
    return [];
  }
  const rows = await selectTasks(db)
    .where('maintenance_tasks.equipment_id', 'in', equipment.map((e) => e.id))
    .execute();
  const tasks = await withSchedules(db, rows, equipment, today);
  const byId = new Map(equipment.map((e) => [e.id, e]));
  const items: DashboardItem[] = [];
  for (const task of tasks) {
    const e = byId.get(task.equipmentId);
    if (e && isEquipmentKind(e.kind)) {
      items.push({ equipment: { id: e.id, name: e.name, kind: e.kind, hasOdometer: e.has_odometer === 1 }, task });
    }
  }
  return items.sort((a, b) => compareUrgency(a.task.schedule, b.task.schedule) || a.equipment.name.localeCompare(b.equipment.name, 'fr'));
}

export async function getTaskRow(db: Db, id: number): Promise<MaintenanceTaskRow | undefined> {
  return db.selectFrom('maintenance_tasks').selectAll().where('id', '=', id).where('archived_at', 'is', null).executeTakeFirst();
}

function taskColumns(values: TaskValues) {
  return {
    name: values.name,
    notes: values.notes,
    interval_months: values.intervalMonths,
    interval_km: values.intervalKm,
    due_on: values.dueOn,
    due_mileage: values.dueMileage,
    baseline_on: values.baselineOn,
    baseline_mileage: values.baselineMileage,
    soon_days: values.soonDays,
    soon_km: values.soonKm,
    component_id: values.componentId,
  };
}

export function usesMileage(values: Pick<TaskValues, 'intervalKm' | 'dueMileage' | 'baselineMileage'>): boolean {
  return values.intervalKm !== null || values.dueMileage !== null || values.baselineMileage !== null;
}

export async function insertTasks(db: Db, equipmentId: number, tasks: TaskValues[], now: Date): Promise<number[]> {
  if (tasks.length === 0) {
    return [];
  }
  const last = await db
    .selectFrom('maintenance_tasks')
    .select((eb) => eb.fn.max('position').as('max'))
    .where('equipment_id', '=', equipmentId)
    .executeTakeFirst();
  const start = (last?.max ?? -1) + 1;
  const nowIso = now.toISOString();
  const rows = await db
    .insertInto('maintenance_tasks')
    .values(
      tasks.map((task, index) => ({
        ...taskColumns(task),
        equipment_id: equipmentId,
        position: start + index,
        created_at: nowIso,
        updated_at: nowIso,
      })),
    )
    .returning('id')
    .execute();
  return rows.map((row) => row.id);
}

export async function updateTask(db: Db, id: number, values: TaskValues, now: Date): Promise<void> {
  await db
    .updateTable('maintenance_tasks')
    .set({ ...taskColumns(values), updated_at: now.toISOString() })
    .where('id', '=', id)
    .execute();
}

export async function deleteTask(db: Db, id: number): Promise<boolean> {
  const result = await db.deleteFrom('maintenance_tasks').where('id', '=', id).executeTakeFirst();
  return result.numDeletedRows > 0n;
}

export async function snoozeTask(db: Db, id: number, until: string | null, now: Date): Promise<void> {
  await db
    .updateTable('maintenance_tasks')
    .set({ snoozed_until: until, updated_at: now.toISOString() })
    .where('id', '=', id)
    .execute();
}

export async function listTemplates(db: Db): Promise<Template[]> {
  const templates = await db.selectFrom('maintenance_templates').selectAll().orderBy('id').execute();
  const tasks = await db.selectFrom('template_tasks').selectAll().orderBy('template_id').orderBy('position').execute();
  const result: Template[] = [];
  for (const template of templates) {
    if (!isEquipmentKind(template.kind)) {
      continue;
    }
    result.push({
      id: template.id,
      kind: template.kind,
      name: template.name,
      isBuiltin: template.is_builtin === 1,
      tasks: tasks
        .filter((task) => task.template_id === template.id)
        .map((task) => ({ name: task.name, intervalMonths: task.interval_months, intervalKm: task.interval_km, notes: task.notes })),
    });
  }
  return result;
}
