import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('interventions')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('equipment_id', 'integer', (col) => col.notNull().references('equipment.id').onDelete('cascade'))
    .addColumn('done_on', 'text', (col) => col.notNull())
    .addColumn('mileage', 'integer')
    .addColumn('description', 'text', (col) => col.notNull())
    .addColumn('cost_cents', 'integer')
    .addColumn('provider', 'text')
    .addColumn('user_id', 'integer', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'text', (col) => col.notNull())
    .addColumn('updated_at', 'text', (col) => col.notNull())
    .modifyEnd(sql`strict`)
    .execute();
  await db.schema.createIndex('interventions_equipment').on('interventions').columns(['equipment_id', 'done_on']).execute();

  await db.schema
    .createTable('intervention_tasks')
    .addColumn('intervention_id', 'integer', (col) => col.notNull().references('interventions.id').onDelete('cascade'))
    .addColumn('task_id', 'integer', (col) => col.notNull().references('maintenance_tasks.id').onDelete('cascade'))
    .addPrimaryKeyConstraint('intervention_tasks_pk', ['intervention_id', 'task_id'])
    .modifyEnd(sql`strict`)
    .execute();
  await db.schema.createIndex('intervention_tasks_task').on('intervention_tasks').column('task_id').execute();

  await db.schema
    .createTable('intervention_parts')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('intervention_id', 'integer', (col) => col.notNull().references('interventions.id').onDelete('cascade'))
    .addColumn('position', 'integer', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('reference', 'text')
    .addColumn('quantity', 'text')
    .modifyEnd(sql`strict`)
    .execute();

  // A reading created by an intervention is deleted with it.
  await db.schema
    .alterTable('mileage_readings')
    .addColumn('intervention_id', 'integer', (col) => col.references('interventions.id').onDelete('cascade'))
    .execute();
}
