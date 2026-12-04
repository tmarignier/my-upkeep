import { useState } from 'react';
import { EQUIPMENT_FAMILIES } from '../../shared/equipment.ts';
import type { Equipment } from '../../shared/schemas.ts';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { formatMileage } from '../format.ts';
import { FAMILY_LABELS, KIND_LABELS } from '../labels.ts';
import { useEquipmentList } from '../queries.ts';

function EquipmentRow({ equipment }: { equipment: Equipment }) {
  const details = [KIND_LABELS[equipment.kind], equipment.brand, equipment.model].filter(Boolean).join(' · ');
  return (
    <li>
      <a className="list-row" href={`#/equipment/${equipment.id}`}>
        <span className="list-row-main">
          <strong>{equipment.name}</strong>
          <span className="muted small">{details}</span>
        </span>
        {equipment.lastReading && <span className="muted small nowrap">{formatMileage(equipment.lastReading.mileage)}</span>}
      </a>
    </li>
  );
}

export function EquipmentListView() {
  const active = useEquipmentList(false);
  const [showArchived, setShowArchived] = useState(false);
  const archived = useEquipmentList(true, showArchived);

  return (
    <section>
      <div className="title-row">
        <h1>Équipements</h1>
        <a className="button primary" href="#/equipment/new">Ajouter</a>
      </div>
      {active.isPending && <Loading />}
      {active.isError && <ErrorMessage error={active.error} />}
      {active.data && active.data.length === 0 && (
        <p className="empty">
          Aucun équipement pour l'instant. Ajoutez les voitures, vélos et appareils de la maison à entretenir.
        </p>
      )}
      {active.data &&
        EQUIPMENT_FAMILIES.map((family) => {
          const items = active.data.filter((equipment) => equipment.family === family);
          if (items.length === 0) {
            return null;
          }
          return (
            <div key={family}>
              <h2>{FAMILY_LABELS[family]}</h2>
              <ul className="list">
                {items.map((equipment) => <EquipmentRow key={equipment.id} equipment={equipment} />)}
              </ul>
            </div>
          );
        })}

      {!showArchived ? (
        <button type="button" className="link-button" onClick={() => setShowArchived(true)}>
          Voir les équipements archivés
        </button>
      ) : (
        <div>
          <h2>Archivés</h2>
          {archived.isPending && <Loading />}
          {archived.isError && <ErrorMessage error={archived.error} />}
          {archived.data && archived.data.length === 0 && <p className="muted">Aucun équipement archivé.</p>}
          {archived.data && archived.data.length > 0 && (
            <ul className="list">
              {archived.data.map((equipment) => <EquipmentRow key={equipment.id} equipment={equipment} />)}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
