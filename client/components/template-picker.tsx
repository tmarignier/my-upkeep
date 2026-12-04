import type { EquipmentKind } from '../../shared/equipment.ts';
import type { TaskInput, TemplateTask } from '../../shared/schemas.ts';
import { useTemplates } from '../queries.ts';
import { describeInterval } from '../../shared/schedule-text.ts';

/** Template tasks adapted to the equipment: without odometer, km intervals are dropped. */
export function adaptTemplateTask(task: TemplateTask, hasOdometer: boolean): TaskInput | null {
  const intervalKm = hasOdometer ? task.intervalKm : null;
  if (task.intervalMonths === null && intervalKm === null) {
    return null;
  }
  return { name: task.name, notes: task.notes, intervalMonths: task.intervalMonths, intervalKm };
}

export type TemplatePickerProps = {
  kind: EquipmentKind;
  hasOdometer: boolean;
  /** Names of the unchecked tasks. */
  excluded: ReadonlySet<string>;
  onToggle: (name: string) => void;
};

export function useTemplateTasks(kind: EquipmentKind | '', hasOdometer: boolean): TaskInput[] {
  const templates = useTemplates();
  const template = templates.data?.find((t) => t.kind === kind);
  return (template?.tasks ?? []).flatMap((task) => adaptTemplateTask(task, hasOdometer) ?? []);
}

export function TemplatePicker({ kind, hasOdometer, excluded, onToggle }: TemplatePickerProps) {
  const templates = useTemplates();
  const template = templates.data?.find((t) => t.kind === kind);
  const tasks = useTemplateTasks(kind, hasOdometer);
  if (!template || tasks.length === 0) {
    return null;
  }
  return (
    <fieldset className="card">
      <legend>Plan d'entretien proposé : {template.name}</legend>
      <p className="muted small">
        Décochez les tâches qui ne s'appliquent pas. Les périodicités sont indicatives : vérifiez le carnet
        d'entretien. Tout reste modifiable ensuite sur la fiche de l'équipement.
      </p>
      <ul className="template-tasks">
        {tasks.map((task) => (
          <li key={task.name}>
            <label className="checkbox">
              <input type="checkbox" checked={!excluded.has(task.name)} onChange={() => onToggle(task.name)} />
              <span>
                {task.name} <span className="muted small">· {describeInterval({ intervalMonths: task.intervalMonths ?? null, intervalKm: task.intervalKm ?? null })}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
