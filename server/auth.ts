import type { Context, MiddlewareHandler } from 'hono';
import { SUPERVISOR_ADDRESS } from './config.ts';
import type { Db } from './database.ts';
import { toCurrentUser, upsertUser, type CurrentUser, type Identity } from './users.ts';

export type AppEnv = {
  Variables: {
    user: CurrentUser;
  };
};

export type AuthOptions = {
  db: Db;
  inAddon: boolean;
  devUser: string | null;
  admins: readonly string[];
  now: () => Date;
  getRemoteAddress: (c: Context) => string | undefined;
};

export function normalizeAddress(address: string | undefined): string | undefined {
  return address?.startsWith('::ffff:') ? address.slice('::ffff:'.length) : address;
}

/**
 * Inside the add-on, only the Supervisor (ingress) may call the app: anyone else
 * on the network could forge the identity headers.
 */
export function supervisorOnly(options: Pick<AuthOptions, 'inAddon' | 'getRemoteAddress'>): MiddlewareHandler {
  return async (c, next) => {
    if (options.inAddon && normalizeAddress(options.getRemoteAddress(c)) !== SUPERVISOR_ADDRESS) {
      return c.json({ error: 'Forbidden' }, 403);
    }
    await next();
  };
}

/**
 * Header values reach Node.js as latin1; Home Assistant sends UTF-8 names
 * ("Léa"), so they are decoded again when that gives valid UTF-8.
 */
export function decodeHeaderValue(value: string): string {
  if (!/[\u0080-ÿ]/.test(value) || /[^\u0000-ÿ]/.test(value)) {
    return value;
  }
  const decoded = Buffer.from(value, 'latin1').toString('utf8');
  return decoded.includes('�') ? value : decoded;
}

export function readIdentity(headers: Headers, devUser: string | null): Identity | null {
  const haUserId = headers.get('x-remote-user-id')?.trim();
  if (haUserId) {
    const username = decodeHeaderValue(headers.get('x-remote-user-name')?.trim() || haUserId);
    const displayName = decodeHeaderValue(headers.get('x-remote-user-display-name')?.trim() || username);
    return { haUserId, username, displayName };
  }
  if (devUser) {
    return { haUserId: `dev-${devUser}`, username: devUser, displayName: devUser };
  }
  return null;
}

/** Identifies the Home Assistant user and creates them on their first visit. */
export function identify(options: AuthOptions): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const identity = readIdentity(c.req.raw.headers, options.inAddon ? null : options.devUser);
    if (!identity) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    const row = await upsertUser(options.db, identity, options.now());
    c.set('user', toCurrentUser(row, options.admins));
    await next();
  };
}

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('user').isAdmin) {
    return c.json({ error: 'Admin only' }, 403);
  }
  await next();
};
