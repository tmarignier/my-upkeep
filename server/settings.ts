import type { Db } from './database.ts';

export const DEFAULT_DAILY_RUN_HOUR = 9;

export type SettingKey = 'daily_run_hour' | 'last_daily_run_on';

export async function getSetting(db: Db, key: SettingKey): Promise<string | null> {
  const row = await db.selectFrom('settings').select('value').where('key', '=', key).executeTakeFirst();
  return row?.value ?? null;
}

export async function setSetting(db: Db, key: SettingKey, value: string): Promise<void> {
  await db
    .insertInto('settings')
    .values({ key, value })
    .onConflict((oc) => oc.column('key').doUpdateSet({ value }))
    .execute();
}

export async function getDailyRunHour(db: Db): Promise<number> {
  const text = await getSetting(db, 'daily_run_hour');
  const value = text === null ? Number.NaN : Number(text);
  return Number.isInteger(value) && value >= 0 && value <= 23 ? value : DEFAULT_DAILY_RUN_HOUR;
}
