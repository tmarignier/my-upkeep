import { useState, type FormEvent } from 'react';
import type { Component, EquipmentDetail } from '../../shared/schemas.ts';
import { formatDate, formatMileage, parseInteger, todayIso } from '../format.ts';
import { useMountComponent, useRemoveComponent } from '../queries.ts';
import { ErrorMessage } from './states.tsx';
import { TaskRow } from './task-list.tsx';

/** Mounts or removes a component, on a day and at a vehicle mileage. */
function MountForm({ equipment, component, onDone }: { equipment: EquipmentDetail; component: Component; onDone: () => void }) {
  const removing = component.mounted;
  const [on, setOn] = useState(todayIso);
  const [mileage, setMileage] = useState('');
  const others = equipment.components.filter((c) => c.id !== component.id && c.mounted && c.archivedAt === null);
  const [removeIds, setRemoveIds] = useState<ReadonlySet<number>>(new Set());
  const mount = useMountComponent(component.id);
  const remove = useRemoveComponent(component.id);
  const pending = mount.isPending || remove.isPending;
  const error = mount.error ?? remove.error;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const km = equipment.hasOdometer ? parseInteger(mileage) : null;
    if (removing) {
      await remove.mutateAsync({ on, mileage: km });
    } else {
      await mount.mutateAsync({ on, mileage: km, removeIds: [...removeIds] });
    }
    onDone();
  }

  function toggle(id: number) {
    const next = new Set(removeIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setRemoveIds(next);
  }

  return (
    <form className="form inline-form" onSubmit={(event) => void submit(event).catch(() => undefined)}>
      <div className="field-row">
        <label className="field">
          <span>{removing ? 'Déposée le' : 'Montée le'}</span>
          <input type="date" required max={todayIso()} value={on} onChange={(e) => setOn(e.target.value)} />
        </label>
        {equipment.hasOdometer && (
          <label className="field">
            <span>Kilométrage du véhicule</span>
            <input
              inputMode="numeric"
              value={mileage}
              onChange={(e) => setMileage(e.target.value)}
              placeholder={equipment.lastReading ? String(equipment.lastReading.mileage) : ''}
            />
          </label>
        )}
      </div>
      {equipment.hasOdometer && (
        <p className="muted small">Sans kilométrage, celui du dernier relevé à cette date est utilisé.</p>
      )}
      {!removing && others.length > 0 && (
        <fieldset>
          <legend>Déposer en même temps</legend>
          {others.map((other) => (
            <label key={other.id} className="checkbox">
              <input type="checkbox" checked={removeIds.has(other.id)} onChange={() => toggle(other.id)} />
              <span>{other.name}</span>
            </label>
          ))}
        </fieldset>
      )}
      {error && <ErrorMessage error={error} />}
      <div className="actions">
        <button type="submit" className="button small primary" disabled={pending}>
          {removing ? 'Déposer' : 'Monter'}
        </button>
        <button type="button" className="button small" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}

function ComponentCard({ equipment, component }: { equipment: EquipmentDetail; component: Component }) {
  const [mounting, setMounting] = useState(false);
  const tasks = equipment.tasks.filter((task) => task.componentId === component.id);
  const since = component.mounts[0];

  return (
    <li className="component">
      <div className="task-row-head">
        <strong>{component.name}</strong>
        <span className={`badge ${component.mounted ? 'ok' : 'done'}`}>{component.mounted ? 'Montée' : 'Stockée'}</span>
      </div>
      <p className="muted small">
        {component.mileage !== null ? `${formatMileage(component.mileage)} parcourus` : ''}
        {component.mileage !== null && since ? ' · ' : ''}
        {since
          ? component.mounted
            ? `montée depuis le ${formatDate(since.mountedOn)}`
            : since.removedOn
              ? `déposée le ${formatDate(since.removedOn)}`
              : ''
          : 'jamais montée'}
      </p>
      {component.notes && <p className="muted small notes">{component.notes}</p>}
      {mounting ? (
        <MountForm equipment={equipment} component={component} onDone={() => setMounting(false)} />
      ) : (
        <div className="actions">
          <button type="button" className="button small" onClick={() => setMounting(true)}>
            {component.mounted ? 'Déposer' : 'Monter'}
          </button>
          <a className="button small" href={`#/equipment/${equipment.id}/tasks/new?component=${component.id}`}>Ajouter une tâche</a>
          <a className="button small" href={`#/equipment/${equipment.id}/components/${component.id}`}>Modifier</a>
        </div>
      )}
      {tasks.length > 0 && (
        <ul className="list compact">
          {tasks.map((task) => <TaskRow key={task.id} equipment={equipment} task={task} />)}
        </ul>
      )}
    </li>
  );
}

/** Components of the equipment (winter tyres, chain, brake pads), with their own tasks. */
export function ComponentList({ equipment }: { equipment: EquipmentDetail }) {
  const active = equipment.components.filter((c) => c.archivedAt === null);
  const archived = equipment.components.filter((c) => c.archivedAt !== null);
  return (
    <section className="card">
      <div className="title-row">
        <h2>Pièces</h2>
        <a className="button small" href={`#/equipment/${equipment.id}/components/new`}>Ajouter une pièce</a>
      </div>
      {active.length === 0 ? (
        <p className="muted">
          Suivez à part les pièces qui s'usent ou qui changent selon la saison : pneus hiver, chaîne, plaquettes de
          frein… Chacune compte ses propres kilomètres, seulement quand elle est montée.
        </p>
      ) : (
        <ul className="list">
          {active.map((component) => <ComponentCard key={component.id} equipment={equipment} component={component} />)}
        </ul>
      )}
      {archived.length > 0 && (
        <p className="muted small">
          Archivées :{' '}
          {archived.map((component, index) => (
            <span key={component.id}>
              {index > 0 ? ', ' : ''}
              <a href={`#/equipment/${equipment.id}/components/${component.id}`}>{component.name}</a>
            </span>
          ))}
        </p>
      )}
    </section>
  );
}
