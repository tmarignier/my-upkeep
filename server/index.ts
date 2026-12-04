import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { removeOrphanFiles } from './attachments.ts';
import { setupDatabase } from './database.ts';
import { startDailyRunTimer } from './daily-run.ts';
import { createHomeAssistantClient } from './home-assistant.ts';

const packageJson: unknown = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const version =
  typeof packageJson === 'object' && packageJson !== null && 'version' in packageJson
    ? String(packageJson.version)
    : 'unknown';

const config = loadConfig(process.env);
const db = await setupDatabase(config.databasePath);
const supervisorToken = process.env['SUPERVISOR_TOKEN'];
const homeAssistant = createHomeAssistantClient({
  api: config.homeAssistant,
  supervisor: config.inAddon && supervisorToken ? { url: 'http://supervisor', token: supervisorToken } : null,
});
const app = createApp({ db, config, version, homeAssistant, attachmentsDir: config.attachmentsDir });
const orphans = await removeOrphanFiles(db, { dir: config.attachmentsDir });
if (orphans > 0) {
  console.log(`Removed ${orphans} orphan attachment file(s)`);
}
const stopDailyRun = startDailyRunTimer({ db, homeAssistant, now: () => new Date() });
if (!homeAssistant.enabled) {
  console.log('Home Assistant integration disabled (no SUPERVISOR_TOKEN nor HA_API_URL and HA_TOKEN)');
}

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`my-upkeep ${version} listening on port ${info.port}`);
  if (!config.inAddon) {
    console.log(config.devUser ? `Development user: ${config.devUser}` : 'No DEV_USER: requests need X-Remote-User-* headers');
  }
});

function shutdown(): void {
  stopDailyRun();
  server.close();
  void db.destroy().finally(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
