import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { setupDatabase } from './database.ts';

const packageJson: unknown = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const version =
  typeof packageJson === 'object' && packageJson !== null && 'version' in packageJson
    ? String(packageJson.version)
    : 'unknown';

const config = loadConfig(process.env);
const db = await setupDatabase(config.databasePath);
const app = createApp({ db, config, version });

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`my-upkeep ${version} listening on port ${info.port}`);
  if (!config.inAddon) {
    console.log(config.devUser ? `Development user: ${config.devUser}` : 'No DEV_USER: requests need X-Remote-User-* headers');
  }
});

function shutdown(): void {
  server.close();
  void db.destroy().finally(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
