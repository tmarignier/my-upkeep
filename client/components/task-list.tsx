import { useState } from 'react';
import { addDays } from '../../shared/dates.ts';
import type { EquipmentDetail, MaintenanceTask } from '../../shared/schemas.ts';
import { formatDate, formatDateShort, formatMileage, todayIso } from '../format.ts';
import { useDeleteTask, useSnoozeTask } from '../queries.ts';
import { describeDue, describeInterval, remainingText } from '../../shared/schedule-text.ts';
import { ErrorMessage } from './states.tsx';
import { StatusBadge } from './status-badge.tsx';

function SnoozeForm({ task, onDone }: { task: MaintenanceTask; onDone: () => void }) {
  const today = todayIso();
  const [until, setUntil] = useState(() => addDays(today, 30));
  const snooze = useSnoozeTask();
  return (
    <form
      className="form inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        snooze.mutate({ taskId: task.id, until }, { onSuccess: onDone });
      }}
    >
      <label className="field">
        <span>Reporter jusqu'au</span>
        <input type="date" required min={addDays(today, 1)} value={until} onChange={(e) => setUntil(e.target.value)} />
      </label>
      {snooze.isError && <ErrorMessage error={snooze.error} />}
      <div className="actions">
        <button type="submit" className="button small primary" disabled={snooze.isPending}>Reporter</button>
        <button type="button" className="button small" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}

/** ", à 54 000 km": the vehicle's km, or the component's own for a component task. */
function lastDoneMileage(task: MaintenanceTask): string {
  if (task.componentId !== null) {
    const km = task.schedule.baselineSource === 'intervention' ? task.schedule.baselineMileage : null;
    return km !== null ? `, à ${formatMileage(km)} de la pièce` : '';
  }
  return task.lastDone?.mileage != null ? `, à ${formatMileage(task.lastDone.mileage)}` : '';
}

export function TaskRow({ equipment, task }: { equipment: EquipmentDetail; task: MaintenanceTask }) {
  const today = todayIso();
  const [snoozing, setSnoozing] = useState(false);
  const snooze = useSnoozeTask();
  const remove = useDeleteTask();
  const { schedule } = task;
  const remaining = remainingText(schedule);
  const ofComponent = task.componentId !== null;

  return (
    <li className="task-row">
      <div className="task-row-head">
        <strong>{task.name}</strong>
        <StatusBadge schedule={schedule} />
      </div>
      <p className="muted small">{describeInterval(task, ofComponent)}</p>
      {!schedule.completed && (
        <p className="small">
          Prochaine fois : {describeDue(schedule, today, ofComponent)}
          {remaining ? ` (${remaining})` : ''}
        </p>
      )}
      <p className="muted small">
        {task.lastDone
          ? `Dernière fois : ${formatDate(task.lastDone.doneOn)}${lastDoneMileage(task)}`
          : schedule.baselineSource === 'baseline' && schedule.baselineOn
            ? `Point de départ : ${formatDate(schedule.baselineOn)}${schedule.baselineMileage !== null ? `, à ${formatMileage(schedule.baselineMileage)}${ofComponent ? ' de la pièce' : ''}` : ''}`
            : schedule.completed
              ? ''
              : 'Jamais notée : indiquez quand elle a été faite pour une échéance juste.'}
      </p>
      {schedule.uncertain && equipment.hasOdometer && (
        <p className="small uncertain">Échéance incertaine : saisissez un relevé de kilométrage récent.</p>
      )}
      {schedule.snoozed && task.snoozedUntil && (
        <p className="small">
          Reportée jusqu'au {formatDateShort(task.snoozedUntil, today)}.{' '}
          <button type="button" className="link-button small" onClick={() => snooze.mutate({ taskId: task.id, until: null })}>
            Annuler le report
          </button>
        </p>
      )}
      {task.notes && <p className="muted small notes">{task.notes}</p>}
      {snoozing ? (
        <SnoozeForm task={task} onDone={() => setSnoozing(false)} />
      ) : (
        <div className="actions">
          {!schedule.completed && (
            <a className="button small primary" href={`#/equipment/${equipment.id}/interventions/new?task=${task.id}`}>
              Noter l'intervention
            </a>
          )}
          <a className="button small" href={`#/equipment/${equipment.id}/tasks/${task.id}`}>Modifier</a>
          {!schedule.completed && schedule.status !== 'ok' && !schedule.snoozed && (
            <button type="button" className="button small" onClick={() => setSnoozing(true)}>Reporter</button>
          )}
          <button
            type="button"
            className="link-button danger small"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm(`Retirer « ${task.name} » du plan d'entretien ?`)) {
                remove.mutate(task.id);
              }
            }}
          >
            Retirer
          </button>
        </div>
      )}
      {(remove.isError || snooze.isError) && <ErrorMessage error={remove.error ?? snooze.error} />}
    </li>
  );
}

/** Tasks of the equipment itself; those of its components are shown with them. */
export function TaskList({ equipment }: { equipment: EquipmentDetail }) {
  const tasks = equipment.tasks.filter((task) => task.componentId === null);
  return (
    <section className="card">
      <div className="title-row">
        <h2>Plan d'entretien</h2>
        <a className="button small" href={`#/equipment/${equipment.id}/tasks/new`}>Ajouter une tâche</a>
      </div>
      {tasks.length === 0 ? (
        <p className="muted">Aucune tâche d'entretien. Ajoutez celles du carnet d'entretien.</p>
      ) : (
        <ul className="list compact">
          {tasks.map((task) => <TaskRow key={task.id} equipment={equipment} task={task} />)}
        </ul>
      )}
    </section>
  );
}
