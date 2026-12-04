import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, type AppDeps } from '../server/app.ts';
import { setupDatabase, type Db } from '../server/database.ts';

export type TestAppOptions = {
  inAddon?: boolean;
  devUser?: string | null;
  admins?: string[];
  remoteAddress?: string;
  now?: () => Date;
};

export type TestApp = {
  app: ReturnType<typeof createApp>;
  db: Db;
  attachmentsDir: string;
};

export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const db = await setupDatabase(':memory:');
  const attachmentsDir = mkdtempSync(join(tmpdir(), 'my-upkeep-test-'));
  const deps: AppDeps = {
    db,
    config: {
      inAddon: options.inAddon ?? false,
      devUser: options.devUser ?? null,
      admins: options.admins ?? [],
    },
    version: 'test',
    now: options.now ?? (() => new Date('2026-12-04T10:00:00Z')),
    getRemoteAddress: () => options.remoteAddress ?? '127.0.0.1',
    publicDir: './tests/fixtures/public',
    attachmentsDir,
  };
  return { app: createApp(deps), db, attachmentsDir };
}

export const LEA = {
  'X-Remote-User-Id': 'ha-lea',
  'X-Remote-User-Name': 'lea',
  'X-Remote-User-Display-Name': 'Léa',
};

export const PAUL = {
  'X-Remote-User-Id': 'ha-paul',
  'X-Remote-User-Name': 'paul',
  'X-Remote-User-Display-Name': 'Paul',
};

/** Headers for a JSON request from the given user. */
export function jsonHeaders(user: Record<string, string> = LEA): Record<string, string> {
  return { ...user, 'Content-Type': 'application/json' };
}

/** Reads a JSON response body with the type the test expects. */
export async function json<T>(response: Response | Promise<Response>): Promise<T> {
  return (await (await response).json()) as T;
}
