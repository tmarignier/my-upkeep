import { Hono } from 'hono';
import type { AppEnv } from './auth.ts';
import {
  cleanFileName,
  deleteAttachment,
  detectType,
  getAttachment,
  readAttachment,
  saveAttachment,
  toAttachment,
  type AttachmentStore,
} from './attachments.ts';
import type { Db } from './database.ts';
import { UPLOAD_HEADER } from './http.ts';
import { getIntervention } from './interventions.ts';
import { parseId } from './validation.ts';
import { MAX_ATTACHMENT_BYTES } from '../shared/schemas.ts';

export type AttachmentRouteDeps = {
  db: Db;
  store: AttachmentStore;
  now: () => Date;
};

export function attachmentRoutes({ db, store, now }: AttachmentRouteDeps) {
  return new Hono<AppEnv>()
    .post('/interventions/:id/attachments', async (c) => {
      if (c.req.header(UPLOAD_HEADER) !== '1') {
        return c.json({ error: `Uploads need the ${UPLOAD_HEADER} header` }, 400);
      }
      const id = parseId(c.req.param('id'));
      const intervention = id === null ? null : await getIntervention(db, id);
      if (!intervention) {
        return c.json({ error: 'Intervention not found' }, 404);
      }
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      if (bytes.byteLength === 0) {
        return c.json({ error: 'Empty file' }, 400);
      }
      if (bytes.byteLength > MAX_ATTACHMENT_BYTES) {
        return c.json({ error: 'File too large' }, 413);
      }
      const type = detectType(bytes);
      if (!type) {
        return c.json({ error: 'Unsupported file type' }, 415);
      }
      const fileName = cleanFileName(c.req.header('x-file-name'), type);
      const attachmentId = await saveAttachment(db, store, intervention.id, fileName, type, bytes, c.get('user').id, now());
      const record = await getAttachment(db, attachmentId);
      if (!record) {
        throw new Error('Attachment not saved');
      }
      return c.json(toAttachment(record), 201);
    })
    .get('/attachments/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const record = id === null ? null : await getAttachment(db, id);
      if (!record) {
        return c.json({ error: 'Attachment not found' }, 404);
      }
      let content: Buffer;
      try {
        content = await readAttachment(store, record.storageKey);
      } catch {
        return c.json({ error: 'Attachment file missing' }, 404);
      }
      return c.body(new Uint8Array(content), 200, {
        'Content-Type': record.contentType,
        'Content-Length': String(content.byteLength),
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(record.fileName)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=31536000, immutable',
      });
    })
    .delete('/attachments/:id', async (c) => {
      const id = parseId(c.req.param('id'));
      const record = id === null ? null : await getAttachment(db, id);
      if (!record) {
        return c.json({ error: 'Attachment not found' }, 404);
      }
      await deleteAttachment(db, store, record);
      return c.body(null, 204);
    });
}
