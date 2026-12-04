import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import { HTTPException } from 'hono/http-exception';
import { identify, supervisorOnly, type AppEnv } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './database.ts';
import { requireJsonForWrites } from './http.ts';
import { equipmentRoutes } from './equipment-routes.ts';
import { interventionRoutes } from './intervention-routes.ts';
import { meRoutes } from './me-routes.ts';
import { settingsRoutes } from './settings-routes.ts';
import { taskRoutes } from './task-routes.ts';
import { createHomeAssistantClient, type HomeAssistantClient } from './home-assistant.ts';

export type AppDeps = {
  db: Db;
  config: Pick<Config, 'inAddon' | 'devUser' | 'admins'>;
  version: string;
  now?: () => Date;
  getRemoteAddress?: (c: Context) => string | undefined;
  publicDir?: string;
  homeAssistant?: HomeAssistantClient;
};

function nodeRemoteAddress(c: Context): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined;
  }
}

function apiRoutes(deps: AppDeps, now: () => Date) {
  const routeDeps = { db: deps.db, now };
  const homeAssistant = deps.homeAssistant ?? createHomeAssistantClient({ api: null });
  return new Hono<AppEnv>().route('/', meRoutes()).route('/', equipmentRoutes(routeDeps)).route('/', taskRoutes(routeDeps))
    .route('/', interventionRoutes(routeDeps))
    .route('/', settingsRoutes({ db: deps.db, homeAssistant }));
}

export function createApp(deps: AppDeps) {
  const now = deps.now ?? (() => new Date());
  const getRemoteAddress = deps.getRemoteAddress ?? nodeRemoteAddress;

  const app = new Hono<AppEnv>();

  app.use(secureHeaders({ crossOriginEmbedderPolicy: false, xFrameOptions: false }));
  app.use(supervisorOnly({ inAddon: deps.config.inAddon, getRemoteAddress }));
  app.get('/api/health', (c) => c.json({ status: 'ok', version: deps.version }));
  app.use('/api/*', bodyLimit({ maxSize: 256 * 1024 }));
  app.use('/api/*', requireJsonForWrites);
  app.use(
    '/api/*',
    identify({
      db: deps.db,
      inAddon: deps.config.inAddon,
      devUser: deps.config.devUser,
      admins: deps.config.admins,
      now,
      getRemoteAddress,
    }),
  );

  const routes = app.route('/api', apiRoutes(deps, now));

  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));
  app.use('/*', serveStatic({ root: deps.publicDir ?? './public' }));

  app.onError((error, c) => {
    if (error instanceof HTTPException) {
      return error.getResponse();
    }
    console.error(`${c.req.method} ${c.req.path} failed:`, error);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return routes;
}

export type AppType = ReturnType<typeof createApp>;
