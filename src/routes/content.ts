/**
 * The content files, for the signed-in editor.
 *
 * GET   the files and the commit they are from.
 * POST  publish: `{ files: { [path]: { sha, text } }, images: { [path]: sha } }`. A file's `sha` is
 *       its SHA when the editor loaded it. `images` are new images, each with the SHA the upload
 *       route gave for it. Everything is saved as one commit, or nothing is.
 *
 * Answers: 401 not signed in (or the GitHub token stopped working), 409 with `conflicts` when a
 * file changed in the meantime, 422 with `issues` when the content is not valid.
 */
import type { APIRoute } from 'astro';
import config from 'virtual:another-github-cms/config';
import validate from 'virtual:another-github-cms/validate';
import { blobSha, check, collectionByFile, IMAGE_NAME, type FileState, type Snapshot } from '../content.js';
import { failed, json, open, signedOut } from '../server/editor.js';
import { isMedia, StoreError } from '../server/store.js';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  const opened = await open(cookies);
  if (!opened) return signedOut();
  try {
    return json(200, await opened.store.read());
  } catch (error) {
    return failed(error);
  }
};

export const POST: APIRoute = async ({ request, url, cookies }) => {
  // Only this site's own pages may publish.
  if (request.headers.get('origin') !== url.origin) return json(403, { error: 'Wrong origin' });
  const opened = await open(cookies);
  if (!opened) return signedOut();

  const body = (await request.json().catch(() => undefined)) as
    | { files?: Record<string, FileState>; images?: Record<string, string> }
    | undefined;
  const images = body?.images ?? {};
  const badImage = Object.entries(images).some(
    ([path, sha]) => !isMedia(config, path) || !IMAGE_NAME.test(path.split('/').pop()!) || !/^[0-9a-f]{40}$/.test(String(sha)),
  );
  if (badImage) return json(400, { error: 'An image with a name or place the editor does not use' });
  const sent = Object.entries(body?.files ?? {});
  const names = collectionByFile(config);
  if (!sent.length || sent.some(([file, state]) => !names.has(file) || typeof state?.text !== 'string')) {
    return json(400, { error: 'Nothing to publish, or a file the editor does not manage' });
  }

  try {
    // Twice at most: once more if somebody else's commit landed between reading and writing.
    for (let attempt = 0; ; attempt++) {
      const snapshot = await opened.store.read();

      const conflicts = sent.filter(([file, state]) => snapshot.files[file].sha !== state.sha).map(([file]) => file);
      if (conflicts.length) return json(409, { conflicts });

      // A new image never replaces one that is there.
      const taken = Object.keys(images).find((path) => snapshot.media.includes(path));
      if (taken) return json(400, { error: `There is already an image called ${taken.split('/').pop()}` });

      const media = new Set([...snapshot.media, ...Object.keys(images)]);
      const issues = issuesIn(snapshot, media, Object.fromEntries(sent.map(([file, state]) => [file, state.text])));
      if (issues.length) return json(422, { issues });

      const changes = Object.fromEntries(sent.map(([file, state]) => [file, state.text]));
      const labels = sent.map(([file]) => config.collections[names.get(file)!].label);
      try {
        const commit = await opened.store.write(changes, images, `Edit content: ${labels.join(', ')}`, snapshot);
        return json(200, { commit, files: Object.fromEntries((await shasOf(changes)).entries()) });
      } catch (error) {
        if (error instanceof StoreError && error.status === 409 && attempt === 0) continue;
        throw error;
      }
    }
  } catch (error) {
    return failed(error);
  }
};

/** What is wrong with the changed files, checked together with the files that did not change. */
function issuesIn(snapshot: Snapshot, media: Set<string>, changes: Record<string, string>) {
  const names = collectionByFile(config);
  const byFile: Record<string, unknown> = {};
  const byName: Record<string, unknown> = {};
  for (const [file, state] of Object.entries(snapshot.files)) {
    try {
      byFile[file] = JSON.parse(changes[file] ?? state.text);
    } catch {
      return [{ file, path: [], message: 'Not valid JSON' }];
    }
    byName[names.get(file)!] = byFile[file];
  }
  return [...check(config, byName, media), ...validate(byFile)].filter((issue) => issue.file in changes);
}

async function shasOf(changes: Record<string, string>) {
  const shas = new Map<string, { sha: string }>();
  for (const [file, text] of Object.entries(changes)) shas.set(file, { sha: await blobSha(text) });
  return shas;
}
