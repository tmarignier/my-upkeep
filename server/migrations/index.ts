import type { Migration } from 'kysely/migration';
import * as m001 from './001-initial.ts';
import * as m002 from './002-equipment.ts';
import * as m003 from './003-maintenance.ts';
import * as m004 from './004-interventions.ts';
import * as m005 from './005-notifications.ts';
import * as m006 from './006-attachments.ts';
import * as m007 from './007-components.ts';

/** All migrations, in order. A published migration is never modified. */
export const migrations: Record<string, Migration> = {
  '001-initial': m001,
  '002-equipment': m002,
  '003-maintenance': m003 as Migration,
  '004-interventions': m004,
  '005-notifications': m005,
  '006-attachments': m006,
  '007-components': m007,
};
