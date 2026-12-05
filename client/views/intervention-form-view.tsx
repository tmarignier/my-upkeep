import { useId, useState, type FormEvent } from 'react';
import type { EquipmentDetail, Intervention, PartInput } from '../../shared/schemas.ts';
import { ApiError } from '../api.ts';
import { AttachmentList, FilePicker } from '../components/attachments.tsx';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { formatCents, parseEuros, parseInteger, todayIso } from '../format.ts';
import { useDeleteIntervention, useEquipment, useIntervention, useParts, useSaveIntervention, useUploadAttachments } from '../queries.ts';
import { hashParams, navigate } from '../router.ts';
import { taskLabel } from '../../shared/schedule-text.ts';

type PartRow = { key: number; name: string; reference: string; quantity: string };

let nextPartKey = 1;
function partRow(part?: { name: string; reference: string | null; quantity: string | null }): PartRow {
  return { key: nextPartKey++, name: part?.name ?? '', reference: part?.reference ?? '', quantity: part?.quantity ?? '' };
}

function centsText(cents: number | null): string {
  return cents === null ? '' : formatCents(cents).replace(/\s*€$/, '');
}

function InterventionForm({ equipment, intervention }: { equipment: EquipmentDetail; intervention: Intervention | null }) {
  const listId = useId();
  const [doneOn, setDoneOn] = useState(intervention?.doneOn ?? todayIso());
  const [mileage, setMileage] = useState(intervention?.mileage?.toString() ?? '');
  const [taskIds, setTaskIds] = useState<ReadonlySet<number>>(() => {
    if (intervention) {
      return new Set(intervention.tasks.map((task) => task.id));
    }
    const fromDashboard = Number(hashParams().get('task'));
    return new Set(equipment.tasks.some((task) => task.id === fromDashboard) ? [fromDashboard] : []);
  });
  const [description, setDescription] = useState(
    () => intervention?.description ?? equipment.tasks.filter((task) => taskIds.has(task.id)).map((task) => task.name).join(', '),
  );
  const [cost, setCost] = useState(centsText(intervention?.costCents ?? null));
  const [provider, setProvider] = useState(intervention?.provider ?? '');
  const [parts, setParts] = useState<PartRow[]>(() => intervention?.parts.map((part) => partRow(part)) ?? []);
  const [correction, setCorrection] = useState(false);
  const suggestions = useParts(equipment.id);
  const save = useSaveIntervention(equipment.id, intervention?.id ?? null);
  const remove = useDeleteIntervention();
  const upload = useUploadAttachments();
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const conflict = save.error instanceof ApiError && save.error.status === 409;
  const costCents = cost.trim() === '' ? null : parseEuros(cost);
  const costInvalid = cost.trim() !== '' && costCents === null;
  const mileageValue = mileage.trim() === '' ? null : parseInteger(mileage);
  const mileageInvalid = mileage.trim() !== '' && mileageValue === null;
  const tasks = equipment.tasks.filter((task) => !task.schedule.completed || taskIds.has(task.id));

  function toggleTask(id: number) {
    const next = new Set(taskIds);
    if (!next.delete(id)) {
      next.add(id);
    }
    setTaskIds(next);
    if (description === '' && next.size > 0) {
      setDescription(tasks.filter((task) => next.has(task.id)).map((task) => task.name).join(', '));
    }
  }

  function updatePart(key: number, field: keyof Omit<PartRow, 'key'>, value: string) {
    setParts((current) =>
      current.map((part) => {
        if (part.key !== key) {
          return part;
        }
        const updated = { ...part, [field]: value };
        // Picking a known part fills its reference and quantity.
        if (field === 'name' && part.reference === '' && part.quantity === '') {
          const known = suggestions.data?.find((s) => s.name === value);
          if (known) {
            updated.reference = known.reference ?? '';
            updated.quantity = known.quantity ?? '';
          }
        }
        return updated;
      }),
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const partInputs: PartInput[] = parts
      .filter((part) => part.name.trim() !== '')
      .map((part) => ({ name: part.name, reference: part.reference, quantity: part.quantity }));
    const saved = await save.mutateAsync({
      doneOn,
      mileage: equipment.hasOdometer ? mileageValue : null,
      description,
      taskIds: [...taskIds],
      costCents,
      provider,
      parts: partInputs,
      correction,
    });
    if (pendingFiles.length > 0) {
      try {
        await upload.mutateAsync({ interventionId: saved.id, files: pendingFiles });
      } catch {
        // The intervention is saved: stay on it to show the error and retry.
        navigate(`/equipment/${equipment.id}/interventions/${saved.id}`);
        return;
      }
    }
    navigate(`/equipment/${equipment.id}`);
  }

  return (
    <form className="form" onSubmit={(event) => void submit(event).catch(() => undefined)}>
      <div className="field-row">
        <label className="field">
          <span>Date</span>
          <input type="date" required max={todayIso()} value={doneOn} onChange={(e) => setDoneOn(e.target.value)} />
        </label>
        {equipment.hasOdometer && (
          <label className="field">
            <span>Kilométrage</span>
            <input inputMode="numeric" value={mileage} onChange={(e) => setMileage(e.target.value)} placeholder={equipment.lastReading?.mileage.toString() ?? ''} />
            {mileageInvalid && <span className="error small">Nombre entier attendu.</span>}
          </label>
        )}
      </div>
      {conflict && (
        <div className="notice">
          <p>Ce kilométrage ne concorde pas avec les relevés déjà saisis.</p>
          <label className="checkbox">
            <input type="checkbox" checked={correction} onChange={(e) => setCorrection(e.target.checked)} />
            <span>C'est une correction (compteur changé, erreur de saisie)</span>
          </label>
        </div>
      )}
      {tasks.length > 0 && (
        <fieldset className="card">
          <legend>Tâches du plan réalisées</legend>
          <ul className="template-tasks">
            {tasks.map((task) => (
              <li key={task.id}>
                <label className="checkbox">
                  <input type="checkbox" checked={taskIds.has(task.id)} onChange={() => toggleTask(task.id)} />
                  <span>{taskLabel(task)}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="muted small">Une réparation hors plan peut ne cocher aucune tâche.</p>
        </fieldset>
      )}
      <label className="field">
        <span>Description</span>
        <textarea required rows={2} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Révision, changement des pneus avant…" />
      </label>
      <div className="field-row">
        <label className="field">
          <span>Coût total (€)</span>
          <input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="249,90" />
          {costInvalid && <span className="error small">Montant en euros attendu, par exemple 249,90.</span>}
        </label>
        <label className="field">
          <span>Prestataire</span>
          <input maxLength={120} value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Garage, artisan, moi-même" />
        </label>
      </div>

      <fieldset className="card">
        <legend>Pièces et consommables</legend>
        <datalist id={listId}>
          {suggestions.data?.map((part) => <option key={`${part.name}|${part.reference ?? ''}`} value={part.name} />)}
        </datalist>
        {parts.map((part) => (
          <div key={part.key} className="part-row">
            <input aria-label="Pièce" list={listId} value={part.name} onChange={(e) => updatePart(part.key, 'name', e.target.value)} placeholder="Huile 5W30" />
            <input aria-label="Référence" value={part.reference} onChange={(e) => updatePart(part.key, 'reference', e.target.value)} placeholder="Référence" />
            <input aria-label="Quantité" value={part.quantity} onChange={(e) => updatePart(part.key, 'quantity', e.target.value)} placeholder="4,5 L" />
            <button type="button" className="link-button danger small" onClick={() => setParts((current) => current.filter((p) => p.key !== part.key))}>
              Retirer
            </button>
          </div>
        ))}
        <button type="button" className="button small" onClick={() => setParts((current) => [...current, partRow()])}>
          Ajouter une pièce
        </button>
      </fieldset>

      <fieldset className="card">
        <legend>Factures et photos</legend>
        {intervention && <AttachmentList attachments={intervention.attachments} />}
        {pendingFiles.length > 0 && (
          <ul className="pending-files small">
            {pendingFiles.map((file, index) => (
              <li key={`${file.name}-${index}`}>
                {file.name}{' '}
                <button type="button" className="link-button danger small" onClick={() => setPendingFiles((current) => current.filter((_, i) => i !== index))}>
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
        <FilePicker
          disabled={upload.isPending}
          onFiles={(files) => {
            if (intervention) {
              upload.mutate({ interventionId: intervention.id, files });
            } else {
              setPendingFiles((current) => [...current, ...files]);
            }
          }}
        />
        {upload.isPending && <p className="muted small">Envoi en cours…</p>}
        {upload.isError && <ErrorMessage error={upload.error} />}
        {!intervention && pendingFiles.length > 0 && <p className="muted small">Les fichiers seront envoyés à l'enregistrement.</p>}
      </fieldset>

      {save.isError && !conflict && <ErrorMessage error={save.error} />}
      <div className="actions">
        <button type="submit" className="button primary" disabled={save.isPending || upload.isPending || costInvalid || mileageInvalid}>
          Enregistrer
        </button>
        <a className="button" href={`#/equipment/${equipment.id}`}>Annuler</a>
        {intervention && (
          <button
            type="button"
            className="link-button danger"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm('Supprimer cette intervention ? Les échéances des tâches couvertes seront recalculées.')) {
                remove.mutate(intervention.id, { onSuccess: () => navigate(`/equipment/${equipment.id}`) });
              }
            }}
          >
            Supprimer l'intervention
          </button>
        )}
      </div>
    </form>
  );
}

function EditForm({ equipment, interventionId }: { equipment: EquipmentDetail; interventionId: number }) {
  const intervention = useIntervention(interventionId);
  if (intervention.isPending) {
    return <Loading />;
  }
  if (intervention.isError) {
    return <ErrorMessage error={intervention.error} />;
  }
  return <InterventionForm equipment={equipment} intervention={intervention.data} />;
}

export function InterventionFormView({ equipmentId, interventionId }: { equipmentId: number; interventionId: number | null }) {
  const equipment = useEquipment(equipmentId);
  if (equipment.isPending) {
    return <Loading />;
  }
  if (equipment.isError) {
    return <ErrorMessage error={equipment.error} />;
  }
  return (
    <section>
      <p className="breadcrumb"><a href={`#/equipment/${equipmentId}`}>{equipment.data.name}</a></p>
      <h1>{interventionId === null ? 'Noter une intervention' : "Modifier l'intervention"}</h1>
      {interventionId === null ? (
        <InterventionForm equipment={equipment.data} intervention={null} />
      ) : (
        <EditForm equipment={equipment.data} interventionId={interventionId} />
      )}
    </section>
  );
}
