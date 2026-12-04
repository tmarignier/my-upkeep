import { useMe } from './use-me.ts';
import { HomeView } from './views/home-view.tsx';

export function App() {
  const me = useMe();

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

  return (
    <>
      <header className="app-header">
        <a className="brand" href="#/">my-upkeep</a>
      </header>
      <main className="page">
        <HomeView me={me.data} />
      </main>
    </>
  );
}
