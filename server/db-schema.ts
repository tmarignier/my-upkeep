import type { Generated, Insertable, Selectable } from 'kysely';

export interface UsersTable {
  id: Generated<number>;
  ha_user_id: string;
  username: string;
  display_name: string;
  created_at: string;
  last_seen_at: string;
  notify_service: string | null;
}

export type UserRow = Selectable<UsersTable>;
export type NewUserRow = Insertable<UsersTable>;

export interface EquipmentTable {
  id: Generated<number>;
  name: string;
  name_key: string;
  kind: string;
  brand: string | null;
  model: string | null;
  in_service_on: string | null;
  has_odometer: number;
  notes: string | null;
  archived_at: string | null;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export type EquipmentRow = Selectable<EquipmentTable>;

export interface MileageReadingsTable {
  id: Generated<number>;
  equipment_id: number;
  read_on: string;
  mileage: number;
  user_id: number | null;
  created_at: string;
  intervention_id: number | null;
}

export type MileageReadingRow = Selectable<MileageReadingsTable>;

export interface MaintenanceTemplatesTable {
  id: Generated<number>;
  kind: string;
  name: string;
  is_builtin: number;
  created_at: string;
}

export interface TemplateTasksTable {
  id: Generated<number>;
  template_id: number;
  position: number;
  name: string;
  interval_months: number | null;
  interval_km: number | null;
  notes: string | null;
}

export interface MaintenanceTasksTable {
  id: Generated<number>;
  equipment_id: number;
  position: number;
  name: string;
  notes: string | null;
  interval_months: number | null;
  interval_km: number | null;
  due_on: string | null;
  due_mileage: number | null;
  baseline_on: string | null;
  baseline_mileage: number | null;
  soon_days: Generated<number>;
  soon_km: Generated<number>;
  snoozed_until: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  /** The task concerns this component: its km are the component's own. */
  component_id: number | null;
}

export type MaintenanceTaskRow = Selectable<MaintenanceTasksTable>;

export interface InterventionsTable {
  id: Generated<number>;
  equipment_id: number;
  done_on: string;
  mileage: number | null;
  description: string;
  cost_cents: number | null;
  provider: string | null;
  user_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface InterventionTasksTable {
  intervention_id: number;
  task_id: number;
}

export interface InterventionPartsTable {
  id: Generated<number>;
  intervention_id: number;
  position: number;
  name: string;
  reference: string | null;
  quantity: string | null;
}

export interface TaskNotificationsTable {
  task_id: number;
  status: string;
  due_key: string;
  user_id: number;
  sent_at: string;
}

export interface SettingsTable {
  key: string;
  value: string;
}

export interface AttachmentsTable {
  id: Generated<number>;
  intervention_id: number;
  file_name: string;
  content_type: string;
  size_bytes: number;
  storage_key: string;
  user_id: number | null;
  created_at: string;
}

export interface ComponentsTable {
  id: Generated<number>;
  equipment_id: number;
  name: string;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ComponentRow = Selectable<ComponentsTable>;

export interface ComponentMountsTable {
  id: Generated<number>;
  component_id: number;
  mounted_on: string;
  mounted_mileage: number | null;
  removed_on: string | null;
  removed_mileage: number | null;
  created_at: string;
}

export type ComponentMountRow = Selectable<ComponentMountsTable>;

export interface Database {
  users: UsersTable;
  equipment: EquipmentTable;
  mileage_readings: MileageReadingsTable;
  maintenance_templates: MaintenanceTemplatesTable;
  template_tasks: TemplateTasksTable;
  maintenance_tasks: MaintenanceTasksTable;
  interventions: InterventionsTable;
  intervention_tasks: InterventionTasksTable;
  intervention_parts: InterventionPartsTable;
  task_notifications: TaskNotificationsTable;
  settings: SettingsTable;
  attachments: AttachmentsTable;
  components: ComponentsTable;
  component_mounts: ComponentMountsTable;
}
