import { describe, expect, it } from 'vitest';
import config from '../vite.config.ts';

// Same rule as Vite: a key starting with ^ is a regular expression, otherwise a path prefix.
function isProxied(path: string): boolean {
  const keys = Object.keys(config.server?.proxy ?? {});
  return keys.some((key) => (key.startsWith('^') ? new RegExp(key).test(path) : path.startsWith(key)));
}

describe('development proxy', () => {
  it('sends API calls to the server', () => {
    expect(isProxied('/api/me')).toBe(true);
    expect(isProxied('/api/equipment/1')).toBe(true);
  });

  it('leaves the client modules to Vite, including client/api.ts', () => {
    expect(isProxied('/api.ts')).toBe(false);
    expect(isProxied('/main.tsx')).toBe(false);
  });
});
