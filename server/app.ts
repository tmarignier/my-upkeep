import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import { HTTPException } from 'hono/http-exception';
import { identify, supervisorOnly, type AppEnv } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './database.ts';
import { requireJsonForWrites, UPLOAD_HEADER } from './http.ts';
import { MAX_ATTACHMENT_BYTES } from '../shared/schemas.ts';
import { attachmentRoutes } from './attachment-routes.ts';
import { componentRoutes } from './component-routes.ts';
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
  attachmentsDir?: string;
};

function nodeRemoteAddress(c: Context): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined;
  }
}

function apiRoutes(deps: AppDeps, now: () => Date) {
  const store = { dir: deps.attachmentsDir ?? './data/attachments' };
  const routeDeps = { db: deps.db, now, store };
  const homeAssistant = deps.homeAssistant ?? createHomeAssistantClient({ api: null });
  return new Hono<AppEnv>().route('/', meRoutes()).route('/', equipmentRoutes(routeDeps)).route('/', taskRoutes(routeDeps))
    .route('/', interventionRoutes(routeDeps))
    .route('/', settingsRoutes({ db: deps.db, homeAssistant }))
    .route('/', attachmentRoutes(routeDeps))
    .route('/', componentRoutes(routeDeps));
}

export function createApp(deps: AppDeps) {
  const now = deps.now ?? (() => new Date());
  const getRemoteAddress = deps.getRemoteAddress ?? nodeRemoteAddress;

  const app = new Hono<AppEnv>();

  app.use(secureHeaders({ crossOriginEmbedderPolicy: false, xFrameOptions: false }));
  app.use(supervisorOnly({ inAddon: deps.config.inAddon, getRemoteAddress }));
  app.get('/api/health', (c) => c.json({ status: 'ok', version: deps.version }));
  const jsonLimit = bodyLimit({ maxSize: 256 * 1024 });
  // A little above the file limit, so that the route answers 413 itself.
  const uploadLimit = bodyLimit({ maxSize: MAX_ATTACHMENT_BYTES + 1024 });
  app.use('/api/*', (c, next) => (c.req.header(UPLOAD_HEADER) === '1' ? uploadLimit(c, next) : jsonLimit(c, next)));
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
  app.use('/*', async (c, next) => {
    await next();
    if (c.res.ok) {
      // Vite puts a content hash in asset names, so they never change. Without
      // an explicit header, browsers keep index.html heuristically and, after an
      // update, ask for assets that no longer exist: the page stays blank.
      c.header('Cache-Control', c.req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
  });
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
