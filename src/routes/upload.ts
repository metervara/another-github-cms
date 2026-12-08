/**
 * Takes one prepared image from the signed-in editor and stores its bytes, without adding it to the
 * branch. The answer is `{ sha }`, which the editor sends along when it publishes: the image then
 * becomes a file in the same commit as the content that uses it.
 *
 * One image per request keeps each request small enough for a serverless function.
 */
import type { APIRoute } from 'astro';
import { failed, json, open, signedOut } from '../server/editor.js';

export const prerender = false;

/** Netlify's functions take about 6 MB. The editor prepares images to stay well below this. */
const MAX_BYTES = 5_000_000;

const startsWith = (bytes: Uint8Array, text: string, at = 0) => [...text].every((char, index) => bytes[at + index] === char.charCodeAt(0));
const isWebp = (bytes: Uint8Array) => startsWith(bytes, 'RIFF') && startsWith(bytes, 'WEBP', 8);
const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

export const POST: APIRoute = async ({ request, url, cookies }) => {
  if (request.headers.get('origin') !== url.origin) return json(403, { error: 'Wrong origin' });
  const opened = await open(cookies);
  if (!opened) return signedOut();

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_BYTES) return json(413, { error: 'The image is too large' });
  if (!isWebp(bytes) && !isJpeg(bytes)) return json(415, { error: 'Not a WebP or JPEG image' });

  try {
    return json(200, { sha: await opened.store.upload(bytes) });
  } catch (error) {
    return failed(error);
  }
};
