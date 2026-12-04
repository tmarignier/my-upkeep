import type { Db } from './database.ts';
import type { UserRow } from './db-schema.ts';

/** The Home Assistant user, as sent by the ingress. */
export type Identity = {
  haUserId: string;
  username: string;
  displayName: string;
};

export type CurrentUser = {
  id: number;
  haUserId: string;
  username: string;
  displayName: string;
  notifyService: string | null;
  isAdmin: boolean;
};

// Avoid a write on every request: last_seen_at is refreshed at most this often.
const LAST_SEEN_REFRESH_MS = 60 * 60 * 1000;

/** Creates the user on their first visit, and keeps their names up to date. */
export async function upsertUser(db: Db, identity: Identity, now: Date): Promise<UserRow> {
  const nowIso = now.toISOString();
  const existing = await db
    .selectFrom('users')
    .selectAll()
    .where('ha_user_id', '=', identity.haUserId)
    .executeTakeFirst();

  if (!existing) {
    return db
      .insertInto('users')
      .values({
        ha_user_id: identity.haUserId,
        username: identity.username,
        display_name: identity.displayName,
        created_at: nowIso,
        last_seen_at: nowIso,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  const stale = now.getTime() - Date.parse(existing.last_seen_at) > LAST_SEEN_REFRESH_MS;
  if (
    existing.username === identity.username &&
    existing.display_name === identity.displayName &&
    !stale
  ) {
    return existing;
  }
  return db
    .updateTable('users')
    .set({ username: identity.username, display_name: identity.displayName, last_seen_at: nowIso })
    .where('id', '=', existing.id)
    .returningAll()
    .executeTakeFirstOrThrow();
}

export function toCurrentUser(row: UserRow, admins: readonly string[]): CurrentUser {
  return {
    id: row.id,
    haUserId: row.ha_user_id,
    username: row.username,
    displayName: row.display_name,
    notifyService: row.notify_service,
    isAdmin: admins.includes(row.username),
  };
}
