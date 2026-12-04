import { sql, type Generated, type Kysely } from 'kysely';
import { BUILTIN_TEMPLATES, type BuiltinTemplate } from '../builtin-templates.ts';

// The templates of this migration, frozen: later changes to
// builtin-templates.ts must not change what an applied migration did.
const TEMPLATES: BuiltinTemplate[] = structuredClone(BUILTIN_TEMPLATES);

// Tables as this migration writes them.
type MigrationDb = {
  maintenance_templates: { id: Generated<number>; kind: string; name: string; is_builtin: number; created_at: string };
  template_tasks: {
    id: Generated<number>;
    template_id: number;
    position: number;
    name: string;
    interval_months: number | null;
    interval_km: number | null;
    notes: string | null;
  };
};

export async function up(db: Kysely<MigrationDb>): Promise<void> {
  await db.schema
    .createTable('maintenance_templates')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('kind', 'text', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('is_builtin', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('created_at', 'text', (col) => col.notNull())
    .modifyEnd(sql`strict`)
    .execute();

  await db.schema
    .createTable('template_tasks')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('template_id', 'integer', (col) => col.notNull().references('maintenance_templates.id').onDelete('cascade'))
    .addColumn('position', 'integer', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('interval_months', 'integer')
    .addColumn('interval_km', 'integer')
    .addColumn('notes', 'text')
    .modifyEnd(sql`strict`)
    .execute();

  await db.schema
    .createTable('maintenance_tasks')
    .addColumn('id', 'integer', (col) => col.primaryKey().autoIncrement())
    .addColumn('equipment_id', 'integer', (col) => col.notNull().references('equipment.id').onDelete('cascade'))
    .addColumn('position', 'integer', (col) => col.notNull())
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('notes', 'text')
    .addColumn('interval_months', 'integer')
    .addColumn('interval_km', 'integer')
    .addColumn('due_on', 'text')
    .addColumn('due_mileage', 'integer')
    .addColumn('baseline_on', 'text')
    .addColumn('baseline_mileage', 'integer')
    .addColumn('soon_days', 'integer', (col) => col.notNull().defaultTo(30))
    .addColumn('soon_km', 'integer', (col) => col.notNull().defaultTo(1000))
    .addColumn('snoozed_until', 'text')
    .addColumn('archived_at', 'text')
    .addColumn('created_at', 'text', (col) => col.notNull())
    .addColumn('updated_at', 'text', (col) => col.notNull())
    .modifyEnd(sql`strict`)
    .execute();

  await db.schema.createIndex('maintenance_tasks_equipment').on('maintenance_tasks').column('equipment_id').execute();

  const now = new Date().toISOString();
  for (const template of TEMPLATES) {
    const { id } = await db
      .insertInto('maintenance_templates')
      .values({ kind: template.kind, name: template.name, is_builtin: 1, created_at: now })
      .returning('id')
      .executeTakeFirstOrThrow();
    await db
      .insertInto('template_tasks')
      .values(
        template.tasks.map((task, position) => ({
          template_id: id,
          position,
          name: task.name,
          interval_months: task.intervalMonths,
          interval_km: task.intervalKm,
          notes: task.notes,
        })),
      )
      .execute();
  }
}
