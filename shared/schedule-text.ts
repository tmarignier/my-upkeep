// French texts describing due dates, shared by the interface and the notifications.
import { formatDateShort, formatMileage, formatNumber } from './format.ts';
import type { TaskSchedule, TaskStatus } from './schedule.ts';
import type { MaintenanceTask } from './schemas.ts';

export const STATUS_LABELS: Record<TaskStatus, string> = {
  overdue: 'En retard',
  soon: 'Bientôt',
  ok: 'À jour',
};

/** "le 12 mars ou à 75 000 km, vers le 2 avril". */
export function describeDue(schedule: TaskSchedule, today: string): string {
  if (schedule.completed) {
    return 'Terminée';
  }
  const parts: string[] = [];
  if (schedule.dueOn) {
    parts.push(`le ${formatDateShort(schedule.dueOn, today)}`);
  }
  if (schedule.dueMileage !== null) {
    parts.push(
      `à ${formatMileage(schedule.dueMileage)}` +
        (schedule.estimatedDueOn ? `, vers le ${formatDateShort(schedule.estimatedDueOn, today)}` : ''),
    );
  }
  if (parts.length === 0) {
    return 'Échéance inconnue : saisissez un relevé de kilométrage';
  }
  return parts.join(' ou ');
}

/** "Tous les 12 mois ou 15 000 km", or "Une fois". */
export function describeInterval(task: Pick<MaintenanceTask, 'intervalMonths' | 'intervalKm'>): string {
  const parts: string[] = [];
  if (task.intervalMonths !== null) {
    parts.push(task.intervalMonths === 1 ? 'mois' : `${task.intervalMonths} mois`);
  }
  if (task.intervalKm !== null) {
    parts.push(`${formatNumber(task.intervalKm)} km`);
  }
  if (parts.length === 0) {
    return 'Une fois';
  }
  return `Tous les ${parts.join(' ou ')}`;
}

export function remainingText(schedule: TaskSchedule): string | null {
  if (schedule.remainingKm === null || schedule.completed) {
    return null;
  }
  return schedule.remainingKm > 0
    ? `encore ${formatMileage(schedule.remainingKm)}`
    : `dépassé de ${formatMileage(-schedule.remainingKm)}`;
}
