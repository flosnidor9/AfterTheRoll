import type { CharacterCrop } from './data/characters';

export const EXPRESSION_THUMBNAIL_SIZE = 256;
export const EXPRESSION_THUMBNAIL_QUALITY = 82;

/** Same square and anchor used by the profile crop editor. */
export function portraitCropBounds(width: number, height: number, crop: CharacterCrop) {
  const size = Math.min(width, height) / Math.max(1, crop.zoom);
  const x = Math.max(0, Math.min(width - size, (width - size) * (1 + crop.x) / 2));
  const y = Math.max(0, Math.min(height - size, (height - size) * (1 + crop.y) / 2));
  return { x, y, size };
}
