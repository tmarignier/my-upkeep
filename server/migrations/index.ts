import type { Migration } from 'kysely/migration';
import * as m001 from './001-initial.ts';

/** All migrations, in order. A published migration is never modified. */
export const migrations: Record<string, Migration> = {
  '001-initial': m001,
};
