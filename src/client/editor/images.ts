/**
 * Getting a photo ready before it goes into the repo: a tidy name, no larger than the site can use,
 * and saved as WebP (or JPEG where the browser can't write WebP, which is Safari).
 */

import { slugify } from '../../content.js';

/** The longest side of a stored image. The site never shows one larger. */
const MAX_SIDE = 3000;
/** The upload route takes 5 MB. Photos at this size and quality are far below it; this is a backstop. */
const MAX_BYTES = 4_500_000;

export type Prepared = { blob: Blob; extension: 'webp' | 'jpg'; width: number; height: number };

/** "IMG_4032 (final).JPG" → "img-4032-final". */
export const slug = (name: string) => slugify(name.replace(/\.[^.]+$/, '')) || 'image';

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export async function prepare(file: File): Promise<Prepared> {
  let bitmap: ImageBitmap;
  try {
    // Phones store photos sideways with a note on how to turn them. This turns them.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`${file.name} could not be read as an image. Use a JPEG, PNG or WebP file.`);
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.9, 0.8, 0.7]) {
    // A browser that can't write WebP hands back a PNG instead of saying no.
    const webp = await encode(canvas, 'image/webp', quality);
    const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', quality);
    if (blob && blob.size <= MAX_BYTES) {
      return { blob, extension: blob.type === 'image/webp' ? 'webp' : 'jpg', width: canvas.width, height: canvas.height };
    }
  }
  throw new Error(`${file.name} is too large, even after scaling it down.`);
}
