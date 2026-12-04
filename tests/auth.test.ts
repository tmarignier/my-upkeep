import { describe, expect, it } from 'vitest';
import { decodeHeaderValue, normalizeAddress, readIdentity } from '../server/auth.ts';

describe('decodeHeaderValue', () => {
  it('keeps ASCII values', () => {
    expect(decodeHeaderValue('Paul')).toBe('Paul');
  });

  it('decodes UTF-8 bytes read as latin1', () => {
    const latin1 = Buffer.from('Léa', 'utf8').toString('latin1');
    expect(decodeHeaderValue(latin1)).toBe('Léa');
  });

  it('keeps real latin1 text that is not UTF-8', () => {
    expect(decodeHeaderValue('Léa')).toBe('Léa');
  });
});

describe('readIdentity', () => {
  it('reads the ingress headers', () => {
    const headers = new Headers({
      'X-Remote-User-Id': 'abc',
      'X-Remote-User-Name': 'lea',
      'X-Remote-User-Display-Name': 'Léa',
    });
    expect(readIdentity(headers, null)).toEqual({ haUserId: 'abc', username: 'lea', displayName: 'Léa' });
  });

  it('falls back on the login name when there is no display name', () => {
    const headers = new Headers({ 'X-Remote-User-Id': 'abc', 'X-Remote-User-Name': 'lea' });
    expect(readIdentity(headers, null)?.displayName).toBe('lea');
  });

  it('uses the development user without headers', () => {
    expect(readIdentity(new Headers(), 'dev')).toEqual({ haUserId: 'dev-dev', username: 'dev', displayName: 'dev' });
  });

  it('returns null without headers nor development user', () => {
    expect(readIdentity(new Headers(), null)).toBeNull();
  });
});

describe('normalizeAddress', () => {
  it('removes the IPv4-mapped IPv6 prefix', () => {
    expect(normalizeAddress('::ffff:172.30.32.2')).toBe('172.30.32.2');
    expect(normalizeAddress('172.30.32.2')).toBe('172.30.32.2');
    expect(normalizeAddress(undefined)).toBeUndefined();
  });
});
