import type { DashboardItem, MeResponse } from '../../shared/schemas.ts';
import { ErrorMessage, Loading } from '../components/states.tsx';
import { StatusBadge } from '../components/status-badge.tsx';
import { todayIso } from '../format.ts';
import { useDashboard } from '../queries.ts';
import { describeDue, remainingText, taskLabel } from '../../shared/schedule-text.ts';

function DashboardRow({ item, today }: { item: DashboardItem; today: string }) {
  const { equipment, task } = item;
  const remaining = remainingText(task.schedule);
  return (
    <li className="dashboard-row">
      <div className="dashboard-row-head">
        <StatusBadge schedule={task.schedule} />
        <a href={`#/equipment/${equipment.id}`} className="dashboard-title">
          <strong>{equipment.name}</strong> : {taskLabel(task)}
        </a>
      </div>
      <p className="muted small">
        {describeDue(task.schedule, today, task.componentId !== null)}
        {remaining ? ` (${remaining})` : ''}
      </p>
      {task.schedule.uncertain && (
        <p className="small uncertain">
          Échéance incertaine : <a href={`#/equipment/${equipment.id}`}>saisir un relevé</a>
        </p>
      )}
      <div className="actions">
        <a className="button small primary" href={`#/equipment/${equipment.id}/interventions/new?task=${task.id}`}>
          Noter l'intervention
        </a>
      </div>
    </li>
  );
}

export function HomeView({ me }: { me: MeResponse }) {
  const dashboard = useDashboard();
  const today = todayIso();
  const items = dashboard.data ?? [];
  const overdue = items.filter((item) => item.task.schedule.status === 'overdue');
  const soon = items.filter((item) => item.task.schedule.status === 'soon');

  return (
    <section>
      <p className="muted greeting">Bonjour {me.displayName}</p>
      {!me.notifyService && (
        <p className="small"><a href="#/settings">Choisir un téléphone</a> pour recevoir les rappels.</p>
      )}
      <h1>À faire</h1>
      {dashboard.isPending && <Loading />}
      {dashboard.isError && <ErrorMessage error={dashboard.error} />}
      {dashboard.data && items.length === 0 && (
        <p className="empty">
          Rien à faire pour l'instant. Les tâches en retard ou à faire dans les prochaines semaines apparaîtront ici.{' '}
          <a href="#/equipment">Voir les équipements</a>
        </p>
      )}
      {overdue.length > 0 && (
        <>
          <h2>En retard ({overdue.length})</h2>
          <ul className="list dashboard">{overdue.map((item) => <DashboardRow key={item.task.id} item={item} today={today} />)}</ul>
        </>
      )}
      {soon.length > 0 && (
        <>
          <h2>Bientôt ({soon.length})</h2>
          <ul className="list dashboard">{soon.map((item) => <DashboardRow key={item.task.id} item={item} today={today} />)}</ul>
        </>
      )}
    </section>
  );
}
