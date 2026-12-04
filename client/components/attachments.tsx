import { useRef, type ChangeEvent } from 'react';
import type { Attachment } from '../../shared/schemas.ts';
import { attachmentUrl } from '../api.ts';
import { useDeleteAttachment } from '../queries.ts';
import { ErrorMessage } from './states.tsx';

const ACCEPT = 'image/*,application/pdf';

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  }
  return `${(bytes / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

/** Two buttons: the camera directly (iPhone), or any file. */
export function FilePicker({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled?: boolean }) {
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (files.length > 0) {
      onFiles(files);
    }
  };
  return (
    <div className="actions">
      <input ref={camera} type="file" accept={ACCEPT} capture="environment" hidden onChange={onChange} />
      <input ref={picker} type="file" accept={ACCEPT} multiple hidden onChange={onChange} />
      <button type="button" className="button small" disabled={disabled} onClick={() => camera.current?.click()}>
        Prendre une photo
      </button>
      <button type="button" className="button small" disabled={disabled} onClick={() => picker.current?.click()}>
        Choisir un fichier
      </button>
    </div>
  );
}

export function AttachmentList({ attachments }: { attachments: Attachment[] }) {
  const remove = useDeleteAttachment();
  if (attachments.length === 0) {
    return null;
  }
  return (
    <>
      <ul className="attachments">
        {attachments.map((attachment) => (
          <li key={attachment.id}>
            <a href={attachmentUrl(attachment.id)} target="_blank" rel="noreferrer">
              {attachment.contentType === 'application/pdf' ? (
                <span className="attachment-pdf">PDF</span>
              ) : (
                <img src={attachmentUrl(attachment.id)} alt="" loading="lazy" />
              )}
              <span className="small attachment-name">{attachment.fileName}</span>
            </a>
            <span className="muted small">{formatBytes(attachment.sizeBytes)}</span>
            <button
              type="button"
              className="link-button danger small"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Supprimer « ${attachment.fileName} » ?`)) {
                  remove.mutate(attachment.id);
                }
              }}
            >
              Supprimer
            </button>
          </li>
        ))}
      </ul>
      {remove.isError && <ErrorMessage error={remove.error} />}
    </>
  );
}
