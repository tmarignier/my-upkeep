import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('components')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('equipment_id', 'integer', (col) => col.notNull().references('equipment.id').onDelete('cascade'))
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('notes', 'text')
    .addColumn('archived_at', 'text')
    .addColumn('created_at', 'text', (col) => col.notNull())
    .addColumn('updated_at', 'text', (col) => col.notNull())
    .modifyEnd(sql`strict`)
    .execute();
  await db.schema.createIndex('components_equipment').on('components').column('equipment_id').execute();

  await db.schema
    .createTable('component_mounts')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('component_id', 'integer', (col) => col.notNull().references('components.id').onDelete('cascade'))
    .addColumn('mounted_on', 'text', (col) => col.notNull())
    .addColumn('mounted_mileage', 'integer')
    .addColumn('removed_on', 'text')
    .addColumn('removed_mileage', 'integer')
    .addColumn('created_at', 'text', (col) => col.notNull())
    .modifyEnd(sql`strict`)
    .execute();
  await db.schema.createIndex('component_mounts_component').on('component_mounts').column('component_id').execute();

  await db.schema
    .alterTable('maintenance_tasks')
    .addColumn('component_id', 'integer', (col) => col.references('components.id').onDelete('cascade'))
    .execute();
  await db.schema.createIndex('maintenance_tasks_component').on('maintenance_tasks').column('component_id').execute();
}
