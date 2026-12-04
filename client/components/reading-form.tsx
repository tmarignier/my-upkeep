import { useState, type FormEvent } from 'react';
import { ApiError } from '../api.ts';
import { parseInteger, todayIso } from '../format.ts';
import { useAddReading } from '../queries.ts';
import { ErrorMessage } from './states.tsx';

/** Quick mileage entry, meant to be typed when getting out of the car. */
export function ReadingForm({ equipmentId, onDone }: { equipmentId: number; onDone?: () => void }) {
  const [readOn, setReadOn] = useState(todayIso);
  const [mileage, setMileage] = useState('');
  const [correction, setCorrection] = useState(false);
  const add = useAddReading(equipmentId);
  const conflict =
    add.error instanceof ApiError && add.error.status === 409 && typeof add.error.body === 'object' && add.error.body !== null && 'conflict' in add.error.body
      ? String(add.error.body.conflict)
      : null;
  const value = parseInteger(mileage);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (value === null) {
      return;
    }
    await add.mutateAsync({ readOn, mileage: value, correction });
    setMileage('');
    setCorrection(false);
    add.reset();
    onDone?.();
  }

  return (
    <form className="form inline-form" onSubmit={(event) => void submit(event).catch(() => undefined)}>
      <div className="field-row">
        <label className="field">
          <span>Kilométrage</span>
          <input inputMode="numeric" required value={mileage} onChange={(e) => setMileage(e.target.value)} placeholder="75 000" />
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" required max={todayIso()} value={readOn} onChange={(e) => setReadOn(e.target.value)} />
        </label>
      </div>
      {conflict && (
        <div className="notice">
          <p>
            {conflict === 'lower_than_previous'
              ? 'Ce kilométrage est inférieur au relevé précédent.'
              : 'Ce kilométrage est supérieur à un relevé plus récent.'}
          </p>
          <label className="checkbox">
            <input type="checkbox" checked={correction} onChange={(e) => setCorrection(e.target.checked)} />
            <span>C'est une correction (compteur changé, erreur de saisie)</span>
          </label>
        </div>
      )}
      {add.isError && !conflict && <ErrorMessage error={add.error} />}
      <div className="actions">
        <button type="submit" className="button primary" disabled={add.isPending || value === null}>
          Enregistrer le relevé
        </button>
      </div>
    </form>
  );
}
