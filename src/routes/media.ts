/**
 * An image from a media folder, for the signed-in editor: `?path=content/images/artworks/a.jpg`.
 * The editor's form shows it, and so does the page when it was built before the image was chosen.
 * Visitors never use this; they get the images the build made.
 */
import type { APIRoute } from 'astro';
import config from 'virtual:another-github-cms/config';
import { failed, open, signedOut } from '../server/editor.js';
import { isMedia, StoreError } from '../server/store.js';

export const prerender = false;

export const GET: APIRoute = async ({ url, cookies }) => {
  const opened = await open(cookies);
  if (!opened) return signedOut();
  const path = url.searchParams.get('path') ?? '';
  if (!isMedia(config, path)) return new Response(null, { status: 404 });
  try {
    return await opened.store.image(path);
  } catch (error) {
    if (error instanceof StoreError && error.status === 404) return new Response(null, { status: 404 });
    return failed(error);
  }
};
