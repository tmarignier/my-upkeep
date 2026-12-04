import { describe, expect, it } from 'vitest';
import { checkVersions, readVersions } from '../scripts/check-version.ts';
import { localConfig } from '../scripts/local-addon.ts';

describe('versions', () => {
  it('match in package.json, config.yaml and CHANGELOG.md', () => {
    expect(checkVersions(readVersions())).toEqual([]);
  });

  it('reports a mismatch and a wrong tag', () => {
    const errors = checkVersions({ packageVersion: '1.2.0', addonVersion: '1.1.0', changelogVersion: '1.2.0' }, 'v1.3.0');
    expect(errors).toHaveLength(2);
  });
});

describe('local add-on', () => {
  it('removes the image line and comments so that Home Assistant builds the Dockerfile', () => {
    const config = 'name: my-upkeep\n# comment\nimage: ghcr.io/x/{arch}-my-upkeep\nslug: my_upkeep';
    expect(localConfig(config)).toBe('name: my-upkeep\nslug: my_upkeep');
  });
});
