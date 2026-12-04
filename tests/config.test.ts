import { describe, expect, it } from 'vitest';
import { loadConfig, parseAddonOptions } from '../server/config.ts';

describe('loadConfig', () => {
  it('uses development defaults', () => {
    const config = loadConfig({});
    expect(config).toEqual({
      port: 3001,
      databasePath: './data/my-upkeep.db',
      attachmentsDir: './data/attachments',
      inAddon: false,
      devUser: null,
      admins: [],
      homeAssistant: null,
    });
  });

  it('reads DEV_USER and ADMINS in development', () => {
    const config = loadConfig({ DEV_USER: 'lea', ADMINS: 'lea, paul ,', PORT: '4000' });
    expect(config.devUser).toBe('lea');
    expect(config.admins).toEqual(['lea', 'paul']);
    expect(config.port).toBe(4000);
  });

  it('enables Home Assistant in development with HA_API_URL and HA_TOKEN', () => {
    const config = loadConfig({ HA_API_URL: 'http://ha.local:8123/api/', HA_TOKEN: 'secret' });
    expect(config.homeAssistant).toEqual({ url: 'http://ha.local:8123/api', token: 'secret' });
  });

  it('ignores DEV_USER and ADMINS in the add-on and reads the add-on options', () => {
    const paths: string[] = [];
    const config = loadConfig(
      { SUPERVISOR_TOKEN: 'token', DEV_USER: 'lea', ADMINS: 'lea' },
      (path) => {
        paths.push(path);
        return { admins: ['paul'] };
      },
    );
    expect(paths).toEqual(['/data/options.json']);
    expect(config.inAddon).toBe(true);
    expect(config.devUser).toBeNull();
    expect(config.admins).toEqual(['paul']);
    expect(config.databasePath).toBe('/data/my-upkeep.db');
    expect(config.attachmentsDir).toBe('/data/attachments');
    expect(config.homeAssistant).toEqual({ url: 'http://supervisor/core/api', token: 'token' });
  });
});

describe('parseAddonOptions', () => {
  it('defaults admins to an empty list', () => {
    expect(parseAddonOptions({})).toEqual({ admins: [] });
  });

  it('rejects invalid options', () => {
    expect(() => parseAddonOptions({ admins: 'lea' })).toThrow();
  });
});
