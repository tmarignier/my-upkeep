export const MAX_PHOTO_SIDE = 2000;

/** Size that fits in MAX_PHOTO_SIDE, keeping the proportions. */
export function fitSize(width: number, height: number, maxSide = MAX_PHOTO_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
