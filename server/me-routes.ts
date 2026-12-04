import { Hono } from 'hono';
import type { AppEnv } from './auth.ts';
import type { MeResponse } from '../shared/schemas.ts';

export function meRoutes() {
  return new Hono<AppEnv>().get('/me', (c) => {
    const user = c.get('user');
    const body: MeResponse = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      isAdmin: user.isAdmin,
      notifyService: user.notifyService,
    };
    return c.json(body);
  });
}
