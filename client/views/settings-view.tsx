import type { MeResponse } from '../../shared/schemas.ts';
import { formatBytes } from '../components/attachments.tsx';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { useHomeAssistantStatus, useNotifyTest, useSaveSettings, useSetNotifyService, useSettings } from '../queries.ts';

function PhoneSettings({ me }: { me: MeResponse }) {
  const status = useHomeAssistantStatus();
  const setService = useSetNotifyService();
  const test = useNotifyTest();

  if (status.isPending) {
    return <Loading />;
  }
  if (status.isError) {
    return <ErrorMessage error={status.error} />;
  }
  if (!status.data.enabled) {
    return <p className="muted">Les notifications passent par Home Assistant, qui n'est pas relié à cette installation.</p>;
  }
  if (status.data.error) {
    return <p className="error">Home Assistant ne répond pas. Réessayez dans un instant.</p>;
  }
  const phones = status.data.phones;
  const current = me.notifyService;
  const unknownCurrent = current !== null && !phones.some((phone) => phone.service === current);

  return (
    <>
      <label className="field">
        <span>Téléphone qui reçoit mes rappels</span>
        <select
          value={current ?? ''}
          disabled={setService.isPending}
          onChange={(e) => {
            test.reset();
            setService.mutate(e.target.value === '' ? null : e.target.value);
          }}
        >
          <option value="">Aucun</option>
          {unknownCurrent && <option value={current}>{current} (introuvable)</option>}
          {phones.map((phone) => (
            <option key={phone.service} value={phone.service}>{phone.name}</option>
          ))}
        </select>
      </label>
      {phones.length === 0 && (
        <p className="muted small">
          Aucun téléphone connu : installez l'application Home Assistant sur le téléphone et connectez-la à la maison.
        </p>
      )}
      {setService.isError && <ErrorMessage error={setService.error} />}
      {current && (
        <div className="actions">
          <button type="button" className="button" disabled={test.isPending} onClick={() => test.mutate()}>
            Envoyer une notification de test
          </button>
          {test.isSuccess && <span className="small">Envoyée : elle doit arriver dans quelques secondes.</span>}
        </div>
      )}
      {test.isError && <p className="error">La notification n'a pas pu être envoyée. Vérifiez le téléphone choisi.</p>}
      <p className="muted small">
        Une notification par jour au plus pour chaque tâche qui passe à « bientôt » ou « en retard ».
      </p>
    </>
  );
}

function AdminSettings() {
  const settings = useSettings();
  const save = useSaveSettings();
  if (settings.isPending) {
    return <Loading />;
  }
  if (settings.isError) {
    return <ErrorMessage error={settings.error} />;
  }
  return (
    <>
      <label className="field">
        <span>Heure des rappels</span>
        <select
          value={settings.data.dailyRunHour}
          disabled={save.isPending}
          onChange={(e) => save.mutate(Number(e.target.value))}
        >
          {Array.from({ length: 24 }, (_, hour) => (
            <option key={hour} value={hour}>{hour} h</option>
          ))}
        </select>
      </label>
      {save.isError && <ErrorMessage error={save.error} />}
      <p className="small">
        Pièces jointes : {formatBytes(settings.data.attachmentsBytes)} au total, incluses dans les sauvegardes de Home Assistant.
      </p>
    </>
  );
}

export function SettingsView({ me }: { me: MeResponse }) {
  return (
    <section>
      <h1>Réglages</h1>
      <section className="card">
        <h2>Mes rappels</h2>
        <PhoneSettings me={me} />
      </section>
      {me.isAdmin && (
        <section className="card">
          <h2>Pour toute la famille</h2>
          <AdminSettings />
        </section>
      )}
      <p className="muted small">Connecté en tant que {me.displayName}{me.isAdmin ? ', administrateur' : ''}.</p>
    </section>
  );
}
