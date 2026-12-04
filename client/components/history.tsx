import type { EquipmentDetail } from '../../shared/schemas.ts';
import { formatCents, formatDate, formatMileage } from '../format.ts';
import { useInterventions } from '../queries.ts';
import { ErrorMessage, Loading } from './states.tsx';

export function History({ equipment }: { equipment: EquipmentDetail }) {
  const history = useInterventions(equipment.id);

  return (
    <section className="card">
      <div className="title-row">
        <h2>Historique</h2>
        <a className="button small" href={`#/equipment/${equipment.id}/interventions/new`}>Noter une intervention</a>
      </div>
      {history.isPending && <Loading />}
      {history.isError && <ErrorMessage error={history.error} />}
      {history.data && history.data.interventions.length === 0 && (
        <p className="muted">
          Aucune intervention. Notez aussi les interventions passées (carnet, factures) pour partir d'échéances justes.
        </p>
      )}
      {history.data && history.data.yearlyCosts.some((year) => year.costCents > 0) && (
        <p className="small">
          {history.data.yearlyCosts
            .filter((year) => year.costCents > 0)
            .map((year) => `${year.year} : ${formatCents(year.costCents)}`)
            .join(' · ')}
        </p>
      )}
      {history.data && history.data.interventions.length > 0 && (
        <ul className="list compact">
          {history.data.interventions.map((intervention) => (
            <li key={intervention.id}>
              <a className="list-row" href={`#/equipment/${equipment.id}/interventions/${intervention.id}`}>
                <span className="list-row-main">
                  <strong>{intervention.description}</strong>
                  <span className="muted small">
                    {[
                      formatDate(intervention.doneOn),
                      intervention.mileage !== null ? formatMileage(intervention.mileage) : null,
                      intervention.provider,
                      intervention.userName ? `noté par ${intervention.userName}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {intervention.attachments.length > 0 && (
                    <span className="muted small">
                      {intervention.attachments.length === 1 ? '1 pièce jointe' : `${intervention.attachments.length} pièces jointes`}
                    </span>
                  )}
                  {intervention.parts.length > 0 && (
                    <span className="muted small">
                      {intervention.parts.map((part) => [part.name, part.reference, part.quantity].filter(Boolean).join(' ')).join(', ')}
                    </span>
                  )}
                </span>
                {intervention.costCents !== null && <span className="nowrap">{formatCents(intervention.costCents)}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
