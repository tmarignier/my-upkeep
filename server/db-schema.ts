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

export interface Database {
  users: UsersTable;
}
