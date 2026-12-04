import type { TaskSchedule } from '../../shared/schedule.ts';
import { STATUS_LABELS } from '../../shared/schedule-text.ts';

export function StatusBadge({ schedule }: { schedule: TaskSchedule }) {
  if (schedule.completed) {
    return <span className="badge done">Terminée</span>;
  }
  return <span className={`badge ${schedule.status}`}>{STATUS_LABELS[schedule.status]}</span>;
}
