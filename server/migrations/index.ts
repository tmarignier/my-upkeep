import type { Migration } from 'kysely/migration';
import * as m001 from './001-initial.ts';
import * as m002 from './002-equipment.ts';
import * as m003 from './003-maintenance.ts';

/** All migrations, in order. A published migration is never modified. */
export const migrations: Record<string, Migration> = {
  '001-initial': m001,
  '002-equipment': m002,
  '003-maintenance': m003 as Migration,
};
