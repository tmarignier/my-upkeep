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
}

export type MileageReadingRow = Selectable<MileageReadingsTable>;

export interface Database {
  users: UsersTable;
  equipment: EquipmentTable;
  mileage_readings: MileageReadingsTable;
}
