import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Db } from './database.ts';
import { ATTACHMENT_TYPES, type Attachment, type AttachmentType } from '../shared/schemas.ts';

/** File type from its first bytes, whatever the client claims. */
export function detectType(bytes: Uint8Array): AttachmentType | null {
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return 'image/webp';
  }
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  return null;
}

const EXTENSIONS: Record<AttachmentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** A displayable file name: no path, no control characters, bounded length. */
export function cleanFileName(raw: string | undefined, type: AttachmentType): string {
  let name = '';
  try {
    name = decodeURIComponent(raw ?? '');
  } catch {
    name = '';
  }
  name = (name.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f"]/g, '').trim().slice(0, 200);
  return name === '' ? `piece-jointe.${EXTENSIONS[type]}` : name;
}

function isAttachmentType(value: string): value is AttachmentType {
  return (ATTACHMENT_TYPES as readonly string[]).includes(value);
}

function attachmentsQuery(db: Db) {
  return db
    .selectFrom('attachments as a')
    .leftJoin('users as u', 'u.id', 'a.user_id')
    .select([
      'a.id',
      'a.intervention_id as interventionId',
      'a.file_name as fileName',
      'a.content_type as contentType',
      'a.size_bytes as sizeBytes',
      'a.storage_key as storageKey',
      'u.display_name as userName',
      'a.created_at as createdAt',
    ])
    .orderBy('a.id');
}

export type AttachmentRecord = Attachment & { interventionId: number; storageKey: string };

function toRecord(row: Omit<AttachmentRecord, 'contentType'> & { contentType: string }): AttachmentRecord | null {
  return isAttachmentType(row.contentType) ? { ...row, contentType: row.contentType } : null;
}

export function toAttachment(record: AttachmentRecord): Attachment {
  return {
    id: record.id,
    fileName: record.fileName,
    contentType: record.contentType,
    sizeBytes: record.sizeBytes,
    userName: record.userName,
    createdAt: record.createdAt,
  };
}

export async function listAttachments(db: Db, interventionIds: number[]): Promise<AttachmentRecord[]> {
  if (interventionIds.length === 0) {
    return [];
  }
  const rows = await attachmentsQuery(db).where('a.intervention_id', 'in', interventionIds).execute();
  return rows.flatMap((row) => toRecord(row) ?? []);
}

export async function getAttachment(db: Db, id: number): Promise<AttachmentRecord | null> {
  const row = await attachmentsQuery(db).where('a.id', '=', id).executeTakeFirst();
  return row ? toRecord(row) : null;
}

export type AttachmentStore = {
  dir: string;
};

export async function saveAttachment(
  db: Db,
  store: AttachmentStore,
  interventionId: number,
  fileName: string,
  type: AttachmentType,
  bytes: Uint8Array,
  userId: number,
  now: Date,
): Promise<number> {
  await mkdir(store.dir, { recursive: true });
  const storageKey = `${randomUUID()}.${EXTENSIONS[type]}`;
  await writeFile(join(store.dir, storageKey), bytes, { flag: 'wx' });
  try {
    const row = await db
      .insertInto('attachments')
      .values({
        intervention_id: interventionId,
        file_name: fileName,
        content_type: type,
        size_bytes: bytes.byteLength,
        storage_key: storageKey,
        user_id: userId,
        created_at: now.toISOString(),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return row.id;
  } catch (error) {
    await unlink(join(store.dir, storageKey)).catch(() => undefined);
    throw error;
  }
}

export async function readAttachment(store: AttachmentStore, storageKey: string): Promise<Buffer> {
  return readFile(join(store.dir, storageKey));
}

/** Deletes files from disk, once their rows are gone. */
export async function removeFiles(store: AttachmentStore, storageKeys: string[]): Promise<void> {
  for (const key of storageKeys) {
    await unlink(join(store.dir, key)).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.error(`Cannot delete attachment file ${key}:`, error);
      }
    });
  }
}

export async function deleteAttachment(db: Db, store: AttachmentStore, record: AttachmentRecord): Promise<void> {
  await db.deleteFrom('attachments').where('id', '=', record.id).execute();
  await removeFiles(store, [record.storageKey]);
}

/** Storage keys of the attachments of some interventions or equipment, before they are deleted. */
export async function storageKeysOf(db: Db, filter: { interventionId?: number; equipmentId?: number }): Promise<string[]> {
  let query = db.selectFrom('attachments as a').innerJoin('interventions as i', 'i.id', 'a.intervention_id').select('a.storage_key');
  if (filter.interventionId !== undefined) {
    query = query.where('i.id', '=', filter.interventionId);
  }
  if (filter.equipmentId !== undefined) {
    query = query.where('i.equipment_id', '=', filter.equipmentId);
  }
  return (await query.execute()).map((row) => row.storage_key);
}

export async function totalAttachmentBytes(db: Db): Promise<number> {
  const row = await db
    .selectFrom('attachments')
    .select((eb) => eb.fn.sum<number>('size_bytes').as('total'))
    .executeTakeFirst();
  return Number(row?.total ?? 0);
}

/** Removes files left on disk without a row (crash between the two writes). */
export async function removeOrphanFiles(db: Db, store: AttachmentStore): Promise<number> {
  let files: string[];
  try {
    files = await readdir(store.dir);
  } catch {
    return 0;
  }
  const known = new Set((await db.selectFrom('attachments').select('storage_key').execute()).map((row) => row.storage_key));
  const orphans = files.filter((file) => !known.has(file));
  await removeFiles(store, orphans);
  return orphans.length;
}
