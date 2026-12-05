import { useState, type FormEvent } from 'react';
import type { Component, EquipmentDetail } from '../../shared/schemas.ts';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { formatDate, formatMileage, parseInteger, todayIso } from '../format.ts';
import { useArchiveComponent, useDeleteComponent, useDeleteMount, useEquipment, useSaveComponent } from '../queries.ts';
import { navigate } from '../router.ts';

const SUGGESTIONS = [
  'Pneus hiver',
  'Pneus été',
  'Pneus 4 saisons',
  'Plaquettes de frein avant',
  'Plaquettes de frein arrière',
  'Disques de frein',
  'Batterie',
  'Chaîne',
  'Cassette',
  'Pneu avant',
  'Pneu arrière',
];

function ComponentForm({ equipment, component }: { equipment: EquipmentDetail; component: Component | null }) {
  const [name, setName] = useState(component?.name ?? '');
  const [notes, setNotes] = useState(component?.notes ?? '');
  const [mounted, setMounted] = useState(true);
  const [mountOn, setMountOn] = useState(todayIso);
  const [mileage, setMileage] = useState('');
  const save = useSaveComponent(equipment.id, component?.id ?? null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (component) {
      await save.mutateAsync({ name, notes });
    } else {
      await save.mutateAsync({
        name,
        notes,
        mount: mounted ? { on: mountOn, mileage: equipment.hasOdometer ? parseInteger(mileage) : null } : null,
      });
    }
    navigate(`/equipment/${equipment.id}`);
  }

  return (
    <form className="form" onSubmit={(event) => void submit(event).catch(() => undefined)}>
      <label className="field">
        <span>Pièce</span>
        <input required maxLength={80} list="component-suggestions" value={name} onChange={(e) => setName(e.target.value)} placeholder="Pneus hiver, chaîne…" />
        <datalist id="component-suggestions">
          {SUGGESTIONS.map((suggestion) => <option key={suggestion} value={suggestion} />)}
        </datalist>
      </label>
      {!component && (
        <>
          <label className="checkbox">
            <input type="checkbox" checked={mounted} onChange={(e) => setMounted(e.target.checked)} />
            <span>Montée sur {equipment.name}</span>
          </label>
          {mounted && (
            <div className="field-row">
              <label className="field">
                <span>Depuis le</span>
                <input type="date" required max={todayIso()} value={mountOn} onChange={(e) => setMountOn(e.target.value)} />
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
          )}
          {!mounted && <p className="muted small">Stockée : ses kilomètres ne comptent qu'une fois montée.</p>}
        </>
      )}
      <label className="field">
        <span>Notes</span>
        <textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Marque, dimensions, référence, lieu de stockage…" />
      </label>
      {save.isError && <ErrorMessage error={save.error} />}
      <div className="actions">
        <button type="submit" className="button primary" disabled={save.isPending}>
          {component ? 'Enregistrer' : 'Ajouter'}
        </button>
        <a className="button" href={`#/equipment/${equipment.id}`}>Annuler</a>
      </div>
    </form>
  );
}

function MountHistory({ equipment, component }: { equipment: EquipmentDetail; component: Component }) {
  const remove = useDeleteMount();
  if (component.mounts.length === 0) {
    return null;
  }
  const km = (value: number | null) => (equipment.hasOdometer && value !== null ? `, à ${formatMileage(value)}` : '');
  return (
    <section className="card">
      <h2>Poses et déposes</h2>
      <ul className="list compact">
        {component.mounts.map((mount) => (
          <li key={mount.id} className="list-row">
            <span className="list-row-main">
              <span>Montée le {formatDate(mount.mountedOn)}{km(mount.mountedMileage)}</span>
              <span className="muted small">
                {mount.removedOn ? `Déposée le ${formatDate(mount.removedOn)}${km(mount.removedMileage)}` : 'Toujours montée'}
              </span>
            </span>
            <button
              type="button"
              className="link-button danger small"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm('Supprimer cette période de pose ? Les kilomètres de la pièce seront recalculés.')) {
                  remove.mutate(mount.id);
                }
              }}
            >
              Supprimer
            </button>
          </li>
        ))}
      </ul>
      {remove.isError && <ErrorMessage error={remove.error} />}
    </section>
  );
}

function ComponentActions({ equipment, component }: { equipment: EquipmentDetail; component: Component }) {
  const archive = useArchiveComponent(component.id);
  const remove = useDeleteComponent(component.id);
  const archived = component.archivedAt !== null;
  return (
    <section className="actions spaced">
      <button
        type="button"
        className="button"
        disabled={archive.isPending}
        onClick={() => archive.mutate(!archived, { onSuccess: () => navigate(`/equipment/${equipment.id}`) })}
      >
        {archived ? 'Désarchiver' : 'Archiver (usée, vendue)'}
      </button>
      <button
        type="button"
        className="button danger"
        disabled={remove.isPending}
        onClick={() => {
          if (window.confirm(`Supprimer « ${component.name} » et ses tâches d'entretien ? Cette action est définitive.`)) {
            remove.mutate(undefined, { onSuccess: () => navigate(`/equipment/${equipment.id}`) });
          }
        }}
      >
        Supprimer
      </button>
      {(archive.isError || remove.isError) && <ErrorMessage error={archive.error ?? remove.error} />}
    </section>
  );
}

export function ComponentFormView({ equipmentId, componentId }: { equipmentId: number; componentId: number | null }) {
  const equipment = useEquipment(equipmentId);
  if (equipment.isPending) {
    return <Loading />;
  }
  if (equipment.isError) {
    return <ErrorMessage error={equipment.error} />;
  }
  const component = componentId === null ? null : (equipment.data.components.find((c) => c.id === componentId) ?? null);
  if (componentId !== null && !component) {
    return <p>Cette pièce n'existe plus. <a href={`#/equipment/${equipmentId}`}>Retour</a></p>;
  }
  return (
    <section>
      <p className="breadcrumb"><a href={`#/equipment/${equipmentId}`}>{equipment.data.name}</a></p>
      <h1>{component ? component.name : 'Nouvelle pièce'}</h1>
      {component?.archivedAt && <p className="notice">Archivée : ses tâches n'apparaissent plus dans les échéances.</p>}
      <ComponentForm equipment={equipment.data} component={component} />
      {component && <MountHistory equipment={equipment.data} component={component} />}
      {component && <ComponentActions equipment={equipment.data} component={component} />}
    </section>
  );
}
