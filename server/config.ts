import { readFileSync } from 'node:fs';
import { z } from 'zod';

export type HomeAssistantApi = {
  url: string;
  token: string;
};

export type Config = {
  port: number;
  databasePath: string;
  attachmentsDir: string;
  /** True when running inside the Home Assistant add-on (SUPERVISOR_TOKEN is set). */
  inAddon: boolean;
  /** Login name of the simulated user, development only. */
  devUser: string | null;
  /** Home Assistant login names of the administrators. */
  admins: string[];
  homeAssistant: HomeAssistantApi | null;
};

/** Address of the Home Assistant Supervisor, the only allowed client inside the add-on. */
export const SUPERVISOR_ADDRESS = '172.30.32.2';

const addonOptionsSchema = z.object({
  admins: z.array(z.string()).default([]),
});

export type AddonOptions = z.infer<typeof addonOptionsSchema>;

export function parseAddonOptions(raw: unknown): AddonOptions {
  return addonOptionsSchema.parse(raw);
}

function readAddonOptions(path: string): AddonOptions {
  try {
    return parseAddonOptions(JSON.parse(readFileSync(path, 'utf8')));
  } catch (error) {
    console.error(`Cannot read add-on options from ${path}:`, error);
    return { admins: [] };
  }
}

function splitList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function loadConfig(
  env: NodeJS.ProcessEnv,
  readOptions: (path: string) => AddonOptions = readAddonOptions,
): Config {
  const supervisorToken = env['SUPERVISOR_TOKEN'];
  const inAddon = supervisorToken !== undefined && supervisorToken !== '';
  const port = Number.parseInt(env['PORT'] ?? '3001', 10);

  let homeAssistant: HomeAssistantApi | null = null;
  if (inAddon) {
    homeAssistant = { url: 'http://supervisor/core/api', token: supervisorToken };
  } else if (env['HA_API_URL'] && env['HA_TOKEN']) {
    homeAssistant = { url: env['HA_API_URL'].replace(/\/+$/, ''), token: env['HA_TOKEN'] };
  }

  const admins = inAddon
    ? readOptions(env['ADDON_OPTIONS_PATH'] ?? '/data/options.json').admins
    : splitList(env['ADMINS']);

  return {
    port: Number.isInteger(port) && port > 0 ? port : 3001,
    databasePath: env['DATABASE_PATH'] ?? (inAddon ? '/data/my-upkeep.db' : './data/my-upkeep.db'),
    attachmentsDir: env['ATTACHMENTS_DIR'] ?? (inAddon ? '/data/attachments' : './data/attachments'),
    inAddon,
    devUser: inAddon ? null : env['DEV_USER']?.trim() || null,
    admins,
    homeAssistant,
  };
}
