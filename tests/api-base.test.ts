import { describe, expect, it } from 'vitest';
import { createTestApp, LEA, PAUL } from './helpers.ts';

describe('health', () => {
  it('answers without a user', async () => {
    const { app } = await createTestApp();
    const response = await app.request('/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok', version: 'test' });
  });
});

describe('identity', () => {
  it('rejects a request without identity headers', async () => {
    const { app } = await createTestApp();
    const response = await app.request('/api/me');
    expect(response.status).toBe(401);
  });

  it('creates the user on their first visit', async () => {
    const { app, db } = await createTestApp();
    const response = await app.request('/api/me', { headers: LEA });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: 1,
      username: 'lea',
      displayName: 'Léa',
      isAdmin: false,
      notifyService: null,
    });
    await app.request('/api/me', { headers: LEA });
    const users = await db.selectFrom('users').selectAll().execute();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ ha_user_id: 'ha-lea', created_at: '2026-12-04T10:00:00.000Z' });
  });

  it('updates the display name when it changes in Home Assistant', async () => {
    const { app } = await createTestApp();
    await app.request('/api/me', { headers: LEA });
    const response = await app.request('/api/me', { headers: { ...LEA, 'X-Remote-User-Display-Name': 'Léa M.' } });
    expect(await response.json()).toMatchObject({ id: 1, displayName: 'Léa M.' });
  });

  it('tells whether the user is an administrator', async () => {
    const { app } = await createTestApp({ admins: ['paul'] });
    const lea = await app.request('/api/me', { headers: LEA });
    const paul = await app.request('/api/me', { headers: PAUL });
    expect(await lea.json()).toMatchObject({ isAdmin: false });
    expect(await paul.json()).toMatchObject({ isAdmin: true });
  });

  it('uses the development user without headers', async () => {
    const { app } = await createTestApp({ devUser: 'dev', admins: ['dev'] });
    const response = await app.request('/api/me');
    expect(await response.json()).toMatchObject({ username: 'dev', isAdmin: true });
  });
});

describe('add-on', () => {
  it('accepts requests from the Supervisor', async () => {
    const { app } = await createTestApp({ inAddon: true, remoteAddress: '::ffff:172.30.32.2' });
    const response = await app.request('/api/me', { headers: LEA });
    expect(response.status).toBe(200);
  });

  it('rejects requests that do not come from the Supervisor', async () => {
    const { app } = await createTestApp({ inAddon: true, remoteAddress: '192.168.1.20' });
    expect((await app.request('/api/me', { headers: LEA })).status).toBe(403);
    expect((await app.request('/api/health')).status).toBe(403);
    expect((await app.request('/')).status).toBe(403);
  });

  it('ignores the development user', async () => {
    const { app } = await createTestApp({ inAddon: true, remoteAddress: '172.30.32.2', devUser: 'dev' });
    expect((await app.request('/api/me')).status).toBe(401);
  });
});

describe('protections', () => {
  it('rejects writes that are not JSON', async () => {
    const { app } = await createTestApp();
    const response = await app.request('/api/me', {
      method: 'POST',
      headers: { ...LEA, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'a=1',
    });
    expect(response.status).toBe(415);
  });

  it('answers 404 in JSON for unknown API routes', async () => {
    const { app } = await createTestApp();
    const response = await app.request('/api/unknown', { headers: LEA });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
  });

  it('serves the interface with security headers', async () => {
    const { app } = await createTestApp();
    const response = await app.request('/');
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('my-upkeep');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('static files', () => {
  // A cached index.html would point to the assets of the previous version,
  // which no longer exist after an update: the page would stay blank.
  it('asks the browser to revalidate index.html every time', async () => {
    const { app } = await createTestApp();
    for (const path of ['/', '/index.html']) {
      const response = await app.request(path);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-cache');
    }
  });

  it('caches the hashed assets for good', async () => {
    const { app } = await createTestApp();
    const response = await app.request('/assets/index-abc123.js');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });
});
