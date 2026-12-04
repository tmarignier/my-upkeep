import { errorMessage } from '../api.ts';

export function Loading() {
  return <p className="muted">Chargement…</p>;
}

export function ErrorMessage({ error }: { error: unknown }) {
  return <p className="error" role="alert">{errorMessage(error)}</p>;
}
