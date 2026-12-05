import { useEffect, useState } from 'react';

export type Route =
  | { name: 'dashboard' }
  | { name: 'equipmentList' }
  | { name: 'equipmentNew' }
  | { name: 'equipment'; id: number }
  | { name: 'equipmentEdit'; id: number }
  | { name: 'taskNew'; equipmentId: number }
  | { name: 'taskEdit'; equipmentId: number; taskId: number }
  | { name: 'componentNew'; equipmentId: number }
  | { name: 'componentEdit'; equipmentId: number; componentId: number }
  | { name: 'interventionNew'; equipmentId: number }
  | { name: 'interventionEdit'; equipmentId: number; interventionId: number }
  | { name: 'settings' }
  | { name: 'notFound' };

const patterns: [RegExp, (match: RegExpExecArray) => Route][] = [
  [/^\/?$/, () => ({ name: 'dashboard' })],
  [/^\/equipment$/, () => ({ name: 'equipmentList' })],
  [/^\/settings$/, () => ({ name: 'settings' })],
  [/^\/equipment\/new$/, () => ({ name: 'equipmentNew' })],
  [/^\/equipment\/(\d+)$/, (m) => ({ name: 'equipment', id: Number(m[1]) })],
  [/^\/equipment\/(\d+)\/edit$/, (m) => ({ name: 'equipmentEdit', id: Number(m[1]) })],
  [/^\/equipment\/(\d+)\/tasks\/new$/, (m) => ({ name: 'taskNew', equipmentId: Number(m[1]) })],
  [/^\/equipment\/(\d+)\/components\/new$/, (m) => ({ name: 'componentNew', equipmentId: Number(m[1]) })],
  [/^\/equipment\/(\d+)\/components\/(\d+)$/, (m) => ({ name: 'componentEdit', equipmentId: Number(m[1]), componentId: Number(m[2]) })],
  [/^\/equipment\/(\d+)\/interventions\/new$/, (m) => ({ name: 'interventionNew', equipmentId: Number(m[1]) })],
  [/^\/equipment\/(\d+)\/interventions\/(\d+)$/, (m) => ({ name: 'interventionEdit', equipmentId: Number(m[1]), interventionId: Number(m[2]) })],
  [/^\/equipment\/(\d+)\/tasks\/(\d+)$/, (m) => ({ name: 'taskEdit', equipmentId: Number(m[1]), taskId: Number(m[2]) })],
];

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').split('?')[0] ?? '';
  for (const [pattern, toRoute] of patterns) {
    const match = pattern.exec(path);
    if (match) {
      return toRoute(match);
    }
  }
  return { name: 'notFound' };
}

/** Query parameters after the hash path: #/path?key=value. */
export function hashParams(): URLSearchParams {
  return new URLSearchParams(window.location.hash.split('?')[1] ?? '');
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function navigate(path: string): void {
  window.location.hash = path;
}
