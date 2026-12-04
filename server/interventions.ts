import { listAttachments, toAttachment } from './attachments.ts';
import type { Db } from './database.ts';
import type { LastDoneRecord } from './tasks.ts';
import type { Intervention, InterventionHistory, InterventionValues, Part } from '../shared/schemas.ts';

function interventionsQuery(db: Db) {
  return db
    .selectFrom('interventions as i')
    .leftJoin('users as u', 'u.id', 'i.user_id')
    .select([
      'i.id',
      'i.equipment_id as equipmentId',
      'i.done_on as doneOn',
      'i.mileage',
      'i.description',
      'i.cost_cents as costCents',
      'i.provider',
      'u.display_name as userName',
      'i.created_at as createdAt',
      'i.updated_at as updatedAt',
    ])
    .orderBy('i.done_on', 'desc')
    .orderBy('i.id', 'desc');
}

async function withDetails(
  db: Db,
  rows: Omit<Intervention, 'tasks' | 'parts' | 'attachments'>[],
): Promise<Intervention[]> {
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) {
    return [];
  }
  const tasks = await db
    .selectFrom('intervention_tasks as it')
    .innerJoin('maintenance_tasks as t', 't.id', 'it.task_id')
    .select(['it.intervention_id', 't.id', 't.name'])
    .where('it.intervention_id', 'in', ids)
    .orderBy('t.position')
    .execute();
  const parts = await db
    .selectFrom('intervention_parts')
    .selectAll()
    .where('intervention_id', 'in', ids)
    .orderBy('position')
    .execute();
  const attachments = await listAttachments(db, ids);
  return rows.map((row) => ({
    ...row,
    tasks: tasks.filter((t) => t.intervention_id === row.id).map((t) => ({ id: t.id, name: t.name })),
    parts: parts
      .filter((p) => p.intervention_id === row.id)
      .map((p) => ({ name: p.name, reference: p.reference, quantity: p.quantity })),
    attachments: attachments.filter((a) => a.interventionId === row.id).map(toAttachment),
  }));
}

export async function getIntervention(db: Db, id: number): Promise<Intervention | null> {
  const row = await interventionsQuery(db).where('i.id', '=', id).executeTakeFirst();
  if (!row) {
    return null;
  }
  const [intervention] = await withDetails(db, [row]);
  return intervention ?? null;
}

export async function mustGetIntervention(db: Db, id: number): Promise<Intervention> {
  const intervention = await getIntervention(db, id);
  if (!intervention) {
    throw new Error(`Intervention ${id} not found`);
  }
  return intervention;
}

/** Total cost per year, most recent year first. */
export function yearlyCosts(interventions: readonly Pick<Intervention, 'doneOn' | 'costCents'>[]): InterventionHistory['yearlyCosts'] {
  const byYear = new Map<string, { costCents: number; count: number }>();
  for (const intervention of interventions) {
    const year = intervention.doneOn.slice(0, 4);
    const entry = byYear.get(year) ?? { costCents: 0, count: 0 };
    entry.costCents += intervention.costCents ?? 0;
    entry.count += 1;
    byYear.set(year, entry);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([year, entry]) => ({ year, ...entry }));
}

export async function listInterventions(db: Db, equipmentId: number): Promise<InterventionHistory> {
  const rows = await interventionsQuery(db).where('i.equipment_id', '=', equipmentId).execute();
  const interventions = await withDetails(db, rows);
  return { interventions, yearlyCosts: yearlyCosts(interventions) };
}

/** Parts already used on the equipment, most recent first, without duplicates. */
export async function listParts(db: Db, equipmentId: number): Promise<Part[]> {
  const rows = await db
    .selectFrom('intervention_parts as p')
    .innerJoin('interventions as i', 'i.id', 'p.intervention_id')
    .select(['p.name', 'p.reference', 'p.quantity'])
    .where('i.equipment_id', '=', equipmentId)
    .orderBy('i.done_on', 'desc')
    .orderBy('i.id', 'desc')
    .orderBy('p.position')
    .execute();
  const seen = new Set<string>();
  const result: Part[] = [];
  for (const row of rows) {
    const key = `${row.name.toLocaleLowerCase('fr')}|${(row.reference ?? '').toLocaleLowerCase('fr')}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(row);
    }
  }
  return result;
}

/** Writes the intervention's covered tasks, parts and reading, replacing previous ones. */
async function writeDetails(db: Db, id: number, equipmentId: number, values: InterventionValues, userId: number, nowIso: string) {
  await db.deleteFrom('intervention_tasks').where('intervention_id', '=', id).execute();
  const taskIds = [...new Set(values.taskIds)];
  if (taskIds.length > 0) {
    await db.insertInto('intervention_tasks').values(taskIds.map((taskId) => ({ intervention_id: id, task_id: taskId }))).execute();
  }
  await db.deleteFrom('intervention_parts').where('intervention_id', '=', id).execute();
  if (values.parts.length > 0) {
    await db
      .insertInto('intervention_parts')
      .values(values.parts.map((part, position) => ({ intervention_id: id, position, ...part })))
      .execute();
  }
  await db.deleteFrom('mileage_readings').where('intervention_id', '=', id).execute();
  if (values.mileage !== null) {
    await db
      .insertInto('mileage_readings')
      .values({
        equipment_id: equipmentId,
        read_on: values.doneOn,
        mileage: values.mileage,
        user_id: userId,
        intervention_id: id,
        created_at: nowIso,
      })
      .execute();
  }
}

export async function insertIntervention(
  db: Db,
  equipmentId: number,
  values: InterventionValues,
  userId: number,
  now: Date,
): Promise<number> {
  const nowIso = now.toISOString();
  return db.transaction().execute(async (trx) => {
    const { id } = await trx
      .insertInto('interventions')
      .values({
        equipment_id: equipmentId,
        done_on: values.doneOn,
        mileage: values.mileage,
        description: values.description,
        cost_cents: values.costCents,
        provider: values.provider,
        user_id: userId,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await writeDetails(trx, id, equipmentId, values, userId, nowIso);
    return id;
  });
}

export async function updateIntervention(
  db: Db,
  id: number,
  equipmentId: number,
  values: InterventionValues,
  userId: number,
  now: Date,
): Promise<void> {
  const nowIso = now.toISOString();
  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable('interventions')
      .set({
        done_on: values.doneOn,
        mileage: values.mileage,
        description: values.description,
        cost_cents: values.costCents,
        provider: values.provider,
        updated_at: nowIso,
      })
      .where('id', '=', id)
      .execute();
    await writeDetails(trx, id, equipmentId, values, userId, nowIso);
  });
}

export async function deleteIntervention(db: Db, id: number): Promise<boolean> {
  const result = await db.deleteFrom('interventions').where('id', '=', id).executeTakeFirst();
  return result.numDeletedRows > 0n;
}

/** Latest intervention covering each task. */
export async function lastDoneByTask(db: Db, taskIds: number[]): Promise<Map<number, LastDoneRecord>> {
  const result = new Map<number, LastDoneRecord>();
  if (taskIds.length === 0) {
    return result;
  }
  const rows = await db
    .selectFrom('intervention_tasks as it')
    .innerJoin('interventions as i', 'i.id', 'it.intervention_id')
    .select(['it.task_id', 'i.id', 'i.done_on', 'i.mileage'])
    .where('it.task_id', 'in', taskIds)
    .orderBy('i.done_on', 'desc')
    .orderBy('i.id', 'desc')
    .execute();
  for (const row of rows) {
    if (!result.has(row.task_id)) {
      result.set(row.task_id, { interventionId: row.id, doneOn: row.done_on, mileage: row.mileage });
    }
  }
  return result;
}
