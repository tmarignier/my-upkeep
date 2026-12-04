import { useState, type FormEvent, type ReactNode } from 'react';
import { EQUIPMENT_FAMILIES, EQUIPMENT_KINDS, kindsOfFamily, type EquipmentKind } from '../../shared/equipment.ts';
import type { Equipment } from '../../shared/schemas.ts';
import { ApiError } from '../api.ts';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { FAMILY_LABELS, KIND_LABELS } from '../labels.ts';
import { useEquipment, useSaveEquipment } from '../queries.ts';
import { navigate } from '../router.ts';

type FormState = {
  name: string;
  kind: EquipmentKind | '';
  brand: string;
  model: string;
  inServiceOn: string;
  hasOdometer: boolean;
  notes: string;
};

function initialState(equipment: Equipment | null): FormState {
  return {
    name: equipment?.name ?? '',
    kind: equipment?.kind ?? '',
    brand: equipment?.brand ?? '',
    model: equipment?.model ?? '',
    inServiceOn: equipment?.inServiceOn ?? '',
    hasOdometer: equipment?.hasOdometer ?? false,
    notes: equipment?.notes ?? '',
  };
}

export type EquipmentFormProps = {
  equipment: Equipment | null;
  /** Extra content before the buttons (template choice for a new equipment). */
  children?: (kind: EquipmentKind | '') => ReactNode;
  onSaved?: (equipment: Equipment) => void | Promise<void>;
};

export function EquipmentForm({ equipment, children, onSaved }: EquipmentFormProps) {
  const [form, setForm] = useState(() => initialState(equipment));
  const [odometerTouched, setOdometerTouched] = useState(equipment !== null);
  const save = useSaveEquipment(equipment?.id ?? null);
  const nameTaken = save.error instanceof ApiError && save.error.status === 409;

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function changeKind(kind: EquipmentKind | '') {
    setForm((current) => ({
      ...current,
      kind,
      hasOdometer: !odometerTouched && kind !== '' ? EQUIPMENT_KINDS[kind].hasOdometer : current.hasOdometer,
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (form.kind === '') {
      return;
    }
    const saved = await save.mutateAsync({
      name: form.name,
      kind: form.kind,
      brand: form.brand,
      model: form.model,
      inServiceOn: form.inServiceOn === '' ? null : form.inServiceOn,
      hasOdometer: form.hasOdometer,
      notes: form.notes,
    });
    if (onSaved) {
      await onSaved(saved);
    } else {
      navigate(`/equipment/${saved.id}`);
    }
  }

  return (
    <form className="form" onSubmit={(event) => void submit(event).catch(() => undefined)}>
      <label className="field">
        <span>Nom</span>
        <input required maxLength={80} value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="Clio, Vélo de Léa, Chaudière…" />
        {nameTaken && <span className="error small">Un équipement porte déjà ce nom.</span>}
      </label>
      <label className="field">
        <span>Type</span>
        <select required value={form.kind} onChange={(e) => changeKind(e.target.value as EquipmentKind | '')}>
          <option value="">Choisir…</option>
          {EQUIPMENT_FAMILIES.map((family) => (
            <optgroup key={family} label={FAMILY_LABELS[family]}>
              {kindsOfFamily(family).map((kind) => (
                <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="field-row">
        <label className="field">
          <span>Marque</span>
          <input maxLength={80} value={form.brand} onChange={(e) => update('brand', e.target.value)} />
        </label>
        <label className="field">
          <span>Modèle</span>
          <input maxLength={80} value={form.model} onChange={(e) => update('model', e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Mise en service</span>
        <input type="date" value={form.inServiceOn} onChange={(e) => update('inServiceOn', e.target.value)} />
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={form.hasOdometer}
          onChange={(e) => {
            setOdometerTouched(true);
            update('hasOdometer', e.target.checked);
          }}
        />
        <span>Compteur kilométrique</span>
      </label>
      <label className="field">
        <span>Notes</span>
        <textarea rows={3} maxLength={2000} value={form.notes} onChange={(e) => update('notes', e.target.value)} placeholder="Immatriculation, numéro de série, taille des pneus, référence d'huile…" />
      </label>
      {children?.(form.kind)}
      {save.isError && !nameTaken && <ErrorMessage error={save.error} />}
      <div className="actions">
        <button type="submit" className="button primary" disabled={save.isPending}>
          {equipment ? 'Enregistrer' : 'Ajouter'}
        </button>
        <a className="button" href={equipment ? `#/equipment/${equipment.id}` : '#/equipment'}>Annuler</a>
      </div>
    </form>
  );
}

export function EquipmentNewView() {
  return (
    <section>
      <h1>Nouvel équipement</h1>
      <EquipmentForm equipment={null} />
    </section>
  );
}

export function EquipmentEditView({ id }: { id: number }) {
  const equipment = useEquipment(id);
  return (
    <section>
      <h1>Modifier l'équipement</h1>
      {equipment.isPending && <Loading />}
      {equipment.isError && <ErrorMessage error={equipment.error} />}
      {equipment.data && <EquipmentForm equipment={equipment.data} />}
    </section>
  );
}
