import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanFileName, detectType, removeOrphanFiles } from '../server/attachments.ts';
import type { Attachment, Intervention, Settings } from '../shared/schemas.ts';
import { MAX_ATTACHMENT_BYTES } from '../shared/schemas.ts';
import { createTestApp, json, jsonHeaders, LEA } from './helpers.ts';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const PDF = new TextEncoder().encode('%PDF-1.7\n%âãÏÓ\n1 0 obj');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);
const HTML = new TextEncoder().encode('<html><script>alert(1)</script>');

async function setup() {
  const test = await createTestApp();
  const send = (method: string, path: string, body?: unknown) =>
    test.app.request(path, { method, headers: jsonHeaders(), body: body === undefined ? undefined : JSON.stringify(body) });
  const upload = (bytes: Uint8Array, headers: Record<string, string> = {}, interventionId = 1) =>
    test.app.request(`/api/interventions/${interventionId}/attachments`, {
      method: 'POST',
      headers: { ...LEA, 'Content-Type': 'image/jpeg', 'X-File-Name': encodeURIComponent('Facture garage.jpg'), 'X-My-Upkeep-Upload': '1', ...headers },
      body: bytes,
    });
  await send('POST', '/api/equipment', { name: 'Clio', kind: 'car', hasOdometer: true });
  await send('POST', '/api/equipment/1/interventions', { doneOn: '2026-11-20', description: 'Révision' });
  return { ...test, send, upload, files: () => readdirSync(test.attachmentsDir) };
}

describe('detectType', () => {
  it('recognizes the accepted types by their first bytes', () => {
    expect(detectType(JPEG)).toBe('image/jpeg');
    expect(detectType(PNG)).toBe('image/png');
    expect(detectType(WEBP)).toBe('image/webp');
    expect(detectType(PDF)).toBe('application/pdf');
    expect(detectType(HTML)).toBeNull();
    expect(detectType(new Uint8Array())).toBeNull();
  });
});

describe('cleanFileName', () => {
  it('removes paths and control characters', () => {
    expect(cleanFileName(encodeURIComponent('../../etc/passwd'), 'application/pdf')).toBe('passwd');
    expect(cleanFileName(encodeURIComponent('Facture "été".pdf'), 'application/pdf')).toBe('Facture été.pdf');
    expect(cleanFileName(undefined, 'image/jpeg')).toBe('piece-jointe.jpg');
    expect(cleanFileName('%E0%A4%A', 'image/png')).toBe('piece-jointe.png');
  });
});

describe('attachments', () => {
  it('stores a file under a random name and serves it back', async () => {
    const { app, upload, send, files } = await setup();
    const response = await upload(JPEG);
    expect(response.status).toBe(201);
    const attachment = await json<Attachment>(response);
    expect(attachment).toMatchObject({ id: 1, fileName: 'Facture garage.jpg', contentType: 'image/jpeg', sizeBytes: JPEG.byteLength, userName: 'Léa' });
    expect(files()).toHaveLength(1);
    expect(files()[0]).toMatch(/^[0-9a-f-]{36}\.jpg$/);

    const read = await app.request('/api/attachments/1', { headers: LEA });
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/jpeg');
    expect(read.headers.get('x-content-type-options')).toBe('nosniff');
    expect(read.headers.get('content-disposition')).toBe("inline; filename*=UTF-8''Facture%20garage.jpg");
    expect(new Uint8Array(await read.arrayBuffer())).toEqual(JPEG);

    const intervention = await json<Intervention>(send('GET', '/api/interventions/1'));
    expect(intervention.attachments.map((a) => a.id)).toEqual([1]);
    expect(await json<Settings>(send('GET', '/api/settings'))).toMatchObject({ attachmentsBytes: JPEG.byteLength });
  });

  it('keeps the detected type, not the declared one', async () => {
    const { upload } = await setup();
    expect(await json<Attachment>(upload(PDF, { 'Content-Type': 'image/jpeg' }))).toMatchObject({ contentType: 'application/pdf' });
  });

  it('refuses other types, empty and too large files', async () => {
    const { upload, files } = await setup();
    expect((await upload(HTML, { 'Content-Type': 'text/html' })).status).toBe(415);
    expect((await upload(new Uint8Array())).status).toBe(400);
    const big = new Uint8Array(MAX_ATTACHMENT_BYTES + 1);
    big.set(JPEG);
    expect((await upload(big)).status).toBe(413);
    expect(files()).toEqual([]);
  });

  it('refuses uploads without the upload header', async () => {
    const { app } = await setup();
    const response = await app.request('/api/interventions/1/attachments', {
      method: 'POST',
      headers: { ...LEA, 'Content-Type': 'image/jpeg' },
      body: JPEG,
    });
    expect(response.status).toBe(415);
  });

  it('refuses an upload to an unknown intervention', async () => {
    const { upload } = await setup();
    expect((await upload(JPEG, {}, 99)).status).toBe(404);
  });

  it('deletes a file', async () => {
    const { upload, send, files } = await setup();
    await upload(JPEG);
    expect((await send('DELETE', '/api/attachments/1')).status).toBe(204);
    expect(files()).toEqual([]);
    expect((await send('GET', '/api/attachments/1')).status).toBe(404);
  });

  it('deletes the files with their intervention or equipment', async () => {
    const { upload, send, files } = await setup();
    await upload(JPEG);
    await send('DELETE', '/api/interventions/1');
    expect(files()).toEqual([]);

    await send('POST', '/api/equipment/1/interventions', { doneOn: '2026-11-21', description: 'Pneus' });
    await upload(PDF, {}, 2);
    expect(files()).toHaveLength(1);
    await send('DELETE', '/api/equipment/1');
    expect(files()).toEqual([]);
  });

  it('removes orphan files at startup', async () => {
    const { upload, db, attachmentsDir, files } = await setup();
    await upload(JPEG);
    writeFileSync(join(attachmentsDir, 'orphan.jpg'), JPEG);
    expect(await removeOrphanFiles(db, { dir: attachmentsDir })).toBe(1);
    expect(files()).toHaveLength(1);
    expect(existsSync(join(attachmentsDir, 'orphan.jpg'))).toBe(false);
  });
});
