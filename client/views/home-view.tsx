import type { MeResponse } from '../../shared/schemas.ts';

export function HomeView({ me }: { me: MeResponse }) {
  return (
    <section>
      <h1>Bonjour {me.displayName}</h1>
      {me.isAdmin && <p className="muted">Vous êtes administrateur.</p>}
    </section>
  );
}
