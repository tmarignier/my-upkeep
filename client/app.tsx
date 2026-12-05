import type { MeResponse } from '../shared/schemas.ts';
import { useRoute, type Route } from './router.ts';
import { useMe } from './use-me.ts';
import { ComponentFormView } from './views/component-form-view.tsx';
import { EquipmentEditView, EquipmentNewView } from './views/equipment-form-view.tsx';
import { EquipmentListView } from './views/equipment-list-view.tsx';
import { EquipmentView } from './views/equipment-view.tsx';
import { HomeView } from './views/home-view.tsx';
import { InterventionFormView } from './views/intervention-form-view.tsx';
import { SettingsView } from './views/settings-view.tsx';
import { TaskFormView } from './views/task-form-view.tsx';

function View({ route, me }: { route: Route; me: MeResponse }) {
  switch (route.name) {
    case 'dashboard':
      return <HomeView me={me} />;
    case 'equipmentList':
      return <EquipmentListView />;
    case 'equipmentNew':
      return <EquipmentNewView />;
    case 'equipment':
      return <EquipmentView key={route.id} id={route.id} />;
    case 'equipmentEdit':
      return <EquipmentEditView key={route.id} id={route.id} />;
    case 'taskNew':
      return <TaskFormView key="new" equipmentId={route.equipmentId} taskId={null} />;
    case 'taskEdit':
      return <TaskFormView key={route.taskId} equipmentId={route.equipmentId} taskId={route.taskId} />;
    case 'componentNew':
      return <ComponentFormView key="new" equipmentId={route.equipmentId} componentId={null} />;
    case 'componentEdit':
      return <ComponentFormView key={route.componentId} equipmentId={route.equipmentId} componentId={route.componentId} />;
    case 'interventionNew':
      return <InterventionFormView key="new" equipmentId={route.equipmentId} interventionId={null} />;
    case 'interventionEdit':
      return <InterventionFormView key={route.interventionId} equipmentId={route.equipmentId} interventionId={route.interventionId} />;
    case 'settings':
      return <SettingsView me={me} />;
    case 'notFound':
      return <p>Page introuvable. <a href="#/">Retour à l'accueil</a></p>;
  }
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <a href={href} className={active ? 'nav-link active' : 'nav-link'} aria-current={active ? 'page' : undefined}>
      {children}
    </a>
  );
}

export function App() {
  const me = useMe();
  const route = useRoute();

  if (me.isPending) {
    return <main className="page"><p className="muted">Chargement…</p></main>;
  }
  if (me.isError) {
    return (
      <main className="page">
        <h1>my-upkeep</h1>
        <p className="error">
          Impossible d'identifier l'utilisateur. Ouvrez my-upkeep depuis Home Assistant.
        </p>
      </main>
    );
  }

  const onEquipment = route.name !== 'dashboard' && route.name !== 'settings' && route.name !== 'notFound';
  return (
    <>
      <header className="app-header">
        <nav className="nav">
          <NavLink href="#/" active={route.name === 'dashboard'}>Tableau de bord</NavLink>
          <NavLink href="#/equipment" active={onEquipment}>Équipements</NavLink>
          <NavLink href="#/settings" active={route.name === 'settings'}>Réglages</NavLink>
        </nav>
      </header>
      <main className="page">
        <View route={route} me={me.data} />
      </main>
    </>
  );
}
