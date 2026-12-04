import { sql, type Kysely } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .createTable('equipment')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('name_key', 'text', (col) => col.notNull().unique())
    .addColumn('kind', 'text', (col) => col.notNull())
    .addColumn('brand', 'text')
    .addColumn('model', 'text')
    .addColumn('in_service_on', 'text')
    .addColumn('has_odometer', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('notes', 'text')
    .addColumn('archived_at', 'text')
    .addColumn('created_by', 'integer', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'text', (col) => col.notNull())
    .addColumn('updated_at', 'text', (col) => col.notNull())
    .modifyEnd(sql`strict`)
    .execute();

  await db.schema
    .createTable('mileage_readings')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('equipment_id', 'integer', (col) => col.notNull().references('equipment.id').onDelete('cascade'))
    .addColumn('read_on', 'text', (col) => col.notNull())
    .addColumn('mileage', 'integer', (col) => col.notNull())
    .addColumn('user_id', 'integer', (col) => col.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'text', (col) => col.notNull())
    .modifyEnd(sql`strict`)
    .execute();

  await db.schema
    .createIndex('mileage_readings_equipment')
    .on('mileage_readings')
    .columns(['equipment_id', 'read_on'])
    .execute();
}
