// Photos are reduced in the browser before upload: a few hundred KB instead
// of several MB from a phone camera.
import { fitSize } from '../shared/photo-size.ts';

export const PHOTO_QUALITY = 0.8;

/** Returns a JPEG reduced to MAX_PHOTO_SIDE, or the file itself when it is not a photo or already small. */
export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // HEIC or unreadable image: let the server decide.
    return file;
  }
  const original = { width: bitmap.width, height: bitmap.height };
  const { width, height } = fitSize(original.width, original.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    return file;
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', PHOTO_QUALITY));
  if (!blob) {
    return file;
  }
  const alreadySmall = width === original.width && height === original.height && file.size <= blob.size;
  return alreadySmall && file.type === 'image/jpeg' ? file : blob;
}

/** File name with the extension of the uploaded content. */
export function uploadName(file: File, blob: Blob): string {
  if (blob === file || blob.type !== 'image/jpeg') {
    return file.name;
  }
  return file.name.replace(/\.[^.]*$/, '') + '.jpg';
}
