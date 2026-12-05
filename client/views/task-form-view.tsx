import { useState, type FormEvent } from 'react';
import type { EquipmentDetail, MaintenanceTask } from '../../shared/schemas.ts';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { parseInteger } from '../format.ts';
import { useEquipment, useSaveTask } from '../queries.ts';
import { hashParams, navigate } from '../router.ts';

type Mode = 'periodic' | 'oneOff';

function text(value: number | null): string {
  return value === null ? '' : String(value);
}

function TaskForm({ equipment, task }: { equipment: EquipmentDetail; task: MaintenanceTask | null }) {
  const [mode, setMode] = useState<Mode>(task && task.intervalMonths === null && task.intervalKm === null ? 'oneOff' : 'periodic');
  const [name, setName] = useState(task?.name ?? '');
  const [intervalMonths, setIntervalMonths] = useState(text(task?.intervalMonths ?? null));
  const [intervalKm, setIntervalKm] = useState(text(task?.intervalKm ?? null));
  const [dueOn, setDueOn] = useState(task?.dueOn ?? '');
  const [dueMileage, setDueMileage] = useState(text(task?.dueMileage ?? null));
  const [baselineOn, setBaselineOn] = useState(task?.baselineOn ?? '');
  const [baselineMileage, setBaselineMileage] = useState(text(task?.baselineMileage ?? null));
  const [soonDays, setSoonDays] = useState(String(task?.soonDays ?? 30));
  const [soonKm, setSoonKm] = useState(String(task?.soonKm ?? 1000));
  const [notes, setNotes] = useState(task?.notes ?? '');
  const components = equipment.components.filter((c) => c.archivedAt === null);
  const [componentId, setComponentId] = useState<number | null>(() => {
    if (task) return task.componentId;
    const fromList = Number(hashParams().get('component'));
    return components.some((c) => c.id === fromList) ? fromList : null;
  });
  const save = useSaveTask(equipment.id, task?.id ?? null);
  const km = equipment.hasOdometer;
  // A component task counts the component's own km, not the odometer's.
  const kmOf = componentId !== null ? ' de la pièce' : '';

  const periodic = mode === 'periodic';
  const values = {
    intervalMonths: periodic ? parseInteger(intervalMonths) : null,
    intervalKm: periodic && km ? parseInteger(intervalKm) : null,
    dueOn: !periodic && dueOn !== '' ? dueOn : null,
    dueMileage: !periodic && km ? parseInteger(dueMileage) : null,
  };
  const complete = periodic ? values.intervalMonths !== null || values.intervalKm !== null : values.dueOn !== null || values.dueMileage !== null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    await save.mutateAsync({
      name,
      notes,
      ...values,
      baselineOn: periodic && baselineOn !== '' ? baselineOn : null,
      baselineMileage: periodic && km ? parseInteger(baselineMileage) : null,
      soonDays: parseInteger(soonDays) ?? 30,
      soonKm: parseInteger(soonKm) ?? 1000,
      componentId,
    });
    navigate(`/equipment/${equipment.id}`);
  }

  return (
    <form className="form" onSubmit={(event) => void submit(event).catch(() => undefined)}>
      <label className="field">
        <span>Tâche</span>
        <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Vidange, contrôle technique…" />
      </label>
      {components.length > 0 && (
        <label className="field">
          <span>Concerne</span>
          <select value={componentId ?? ''} onChange={(e) => setComponentId(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">{equipment.name}</option>
            {components.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {componentId !== null && km && (
        <p className="muted small">Les kilomètres comptent seulement quand la pièce est montée.</p>
      )}
      <div className="radio-row" role="radiogroup">
        <label className="checkbox">
          <input type="radio" name="mode" checked={periodic} onChange={() => setMode('periodic')} />
          <span>À refaire régulièrement</span>
        </label>
        <label className="checkbox">
          <input type="radio" name="mode" checked={!periodic} onChange={() => setMode('oneOff')} />
          <span>Une seule fois</span>
        </label>
      </div>
      {periodic ? (
        <>
          <div className="field-row">
            <label className="field">
              <span>Tous les … mois</span>
              <input inputMode="numeric" value={intervalMonths} onChange={(e) => setIntervalMonths(e.target.value)} placeholder="12" />
            </label>
            {km && (
              <label className="field">
                <span>Ou tous les … km{kmOf}</span>
                <input inputMode="numeric" value={intervalKm} onChange={(e) => setIntervalKm(e.target.value)} placeholder="15 000" />
              </label>
            )}
          </div>
          {km && <p className="muted small">Avec les deux, l'échéance est atteinte au premier des deux.</p>}
          {!task?.lastDone && (
            <fieldset className="card">
              <legend>Dernière fois faite</legend>
              <p className="muted small">
                Si la tâche n'a pas encore été notée dans l'application : quand a-t-elle été faite pour la dernière
                fois ? Sans réponse, on compte depuis la mise en service.
              </p>
              <div className="field-row">
                <label className="field">
                  <span>Date</span>
                  <input type="date" value={baselineOn} onChange={(e) => setBaselineOn(e.target.value)} />
                </label>
                {km && (
                  <label className="field">
                    <span>Kilométrage{kmOf}</span>
                    <input inputMode="numeric" value={baselineMileage} onChange={(e) => setBaselineMileage(e.target.value)} />
                  </label>
                )}
              </div>
            </fieldset>
          )}
        </>
      ) : (
        <div className="field-row">
          <label className="field">
            <span>Avant le</span>
            <input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
          </label>
          {km && (
            <label className="field">
              <span>Ou à … km{kmOf}</span>
              <input inputMode="numeric" value={dueMileage} onChange={(e) => setDueMileage(e.target.value)} placeholder="120 000" />
            </label>
          )}
        </div>
      )}
      <details>
        <summary>Prévenir à l'avance</summary>
        <div className="field-row">
          <label className="field">
            <span>Jours avant</span>
            <input inputMode="numeric" value={soonDays} onChange={(e) => setSoonDays(e.target.value)} />
          </label>
          {km && (
            <label className="field">
              <span>Km avant</span>
              <input inputMode="numeric" value={soonKm} onChange={(e) => setSoonKm(e.target.value)} />
            </label>
          )}
        </div>
      </details>
      <label className="field">
        <span>Notes</span>
        <textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Référence d'huile, garage habituel…" />
      </label>
      {save.isError && <ErrorMessage error={save.error} />}
      <div className="actions">
        <button type="submit" className="button primary" disabled={save.isPending || !complete}>
          {task ? 'Enregistrer' : 'Ajouter'}
        </button>
        <a className="button" href={`#/equipment/${equipment.id}`}>Annuler</a>
      </div>
    </form>
  );
}

export function TaskFormView({ equipmentId, taskId }: { equipmentId: number; taskId: number | null }) {
  const equipment = useEquipment(equipmentId);
  if (equipment.isPending) {
    return <Loading />;
  }
  if (equipment.isError) {
    return <ErrorMessage error={equipment.error} />;
  }
  const task = taskId === null ? null : (equipment.data.tasks.find((t) => t.id === taskId) ?? null);
  if (taskId !== null && !task) {
    return <p>Cette tâche n'existe plus. <a href={`#/equipment/${equipmentId}`}>Retour</a></p>;
  }
  return (
    <section>
      <p className="breadcrumb"><a href={`#/equipment/${equipmentId}`}>{equipment.data.name}</a></p>
      <h1>{task ? 'Modifier la tâche' : 'Nouvelle tâche'}</h1>
      <TaskForm equipment={equipment.data} task={task} />
    </section>
  );
}
