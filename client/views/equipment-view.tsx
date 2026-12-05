import { useState } from 'react';
import { daysBetween } from '../../shared/dates.ts';
import type { Equipment, EquipmentDetail } from '../../shared/schemas.ts';
import { ComponentList } from '../components/component-list.tsx';
import { History } from '../components/history.tsx';
import { TaskList } from '../components/task-list.tsx';
import { ReadingForm } from '../components/reading-form.tsx';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { formatDate, formatMileage, todayIso } from '../format.ts';
import { KIND_LABELS } from '../labels.ts';
import { useArchiveEquipment, useDeleteEquipment, useDeleteReading, useEquipment, useReadings } from '../queries.ts';
import { navigate } from '../router.ts';

const READING_REMINDER_DAYS = 60;

function Readings({ equipment }: { equipment: EquipmentDetail }) {
  const [showAll, setShowAll] = useState(false);
  const readings = useReadings(equipment.id, showAll);
  const deleteReading = useDeleteReading();
  const last = equipment.lastReading;
  const stale = last !== null && daysBetween(last.readOn, todayIso()) > READING_REMINDER_DAYS;

  return (
    <section className="card">
      <h2>Kilométrage</h2>
      {last ? (
        <p>
          <strong className="big">{formatMileage(last.mileage)}</strong>{' '}
          <span className="muted">le {formatDate(last.readOn)}</span>
        </p>
      ) : (
        <p className="muted">Aucun relevé pour l'instant.</p>
      )}
      {(stale || !last) && (
        <p className="notice">
          {last ? `Le dernier relevé date de plus de ${READING_REMINDER_DAYS} jours : ` : ''}
          saisissez le kilométrage pour garder des échéances justes.
        </p>
      )}
      <ReadingForm equipmentId={equipment.id} />
      {!showAll ? (
        last && (
          <button type="button" className="link-button" onClick={() => setShowAll(true)}>
            Voir tous les relevés
          </button>
        )
      ) : (
        <>
          {readings.isPending && <Loading />}
          {readings.isError && <ErrorMessage error={readings.error} />}
          {readings.data && (
            <ul className="list compact">
              {readings.data.map((reading) => (
                <li key={reading.id} className="list-row">
                  <span className="list-row-main">
                    <span>{formatMileage(reading.mileage)}</span>
                    <span className="muted small">
                      {formatDate(reading.readOn)}
                      {reading.userName ? ` · ${reading.userName}` : ''}
                      {reading.interventionId !== null ? ' · intervention' : ''}
                    </span>
                  </span>
                  {reading.interventionId === null && (
                    <button
                      type="button"
                      className="link-button danger small"
                      disabled={deleteReading.isPending}
                      onClick={() => {
                        if (window.confirm(`Supprimer le relevé de ${formatMileage(reading.mileage)} ?`)) {
                          deleteReading.mutate(reading.id);
                        }
                      }}
                    >
                      Supprimer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Information({ equipment }: { equipment: Equipment }) {
  const rows: [string, string | null][] = [
    ['Type', KIND_LABELS[equipment.kind]],
    ['Marque', equipment.brand],
    ['Modèle', equipment.model],
    ['Mise en service', equipment.inServiceOn ? formatDate(equipment.inServiceOn) : null],
  ];
  return (
    <section className="card">
      <h2>Informations</h2>
      <dl className="details">
        {rows
          .filter(([, value]) => value !== null)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      {equipment.notes && <p className="notes">{equipment.notes}</p>}
    </section>
  );
}

function Actions({ equipment }: { equipment: Equipment }) {
  const archive = useArchiveEquipment(equipment.id);
  const remove = useDeleteEquipment(equipment.id);
  const archived = equipment.archivedAt !== null;

  return (
    <section className="actions spaced">
      <a className="button" href={`#/equipment/${equipment.id}/edit`}>Modifier</a>
      <button type="button" className="button" disabled={archive.isPending} onClick={() => archive.mutate(!archived)}>
        {archived ? 'Désarchiver' : 'Archiver'}
      </button>
      <button
        type="button"
        className="button danger"
        disabled={remove.isPending}
        onClick={() => {
          if (window.confirm(`Supprimer « ${equipment.name} » et tout son historique ? Cette action est définitive.`)) {
            remove.mutate(undefined, { onSuccess: () => navigate('/equipment') });
          }
        }}
      >
        Supprimer
      </button>
      {(archive.isError || remove.isError) && <ErrorMessage error={archive.error ?? remove.error} />}
    </section>
  );
}

export function EquipmentView({ id }: { id: number }) {
  const equipment = useEquipment(id);

  if (equipment.isPending) {
    return <Loading />;
  }
  if (equipment.isError) {
    return <ErrorMessage error={equipment.error} />;
  }
  const data = equipment.data;
  return (
    <section>
      <p className="breadcrumb"><a href="#/equipment">Équipements</a></p>
      <h1>{data.name}</h1>
      {data.archivedAt && <p className="notice">Archivé : cet équipement n'apparaît plus dans les échéances.</p>}
      {data.hasOdometer && <Readings equipment={data} />}
      <TaskList equipment={data} />
      <ComponentList equipment={data} />
      <History equipment={data} />
      <Information equipment={data} />
      <Actions equipment={data} />
    </section>
  );
}
