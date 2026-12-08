/**
 * Reading and writing the content files. On GitHub in production; in `astro dev` without a GitHub
 * App, the files in the working tree.
 */
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { CmsConfig } from '../config.js';
import { blobSha, type Snapshot } from '../content.js';
import type { Session } from './session.js';

const API = 'https://api.github.com';

/** GitHub said no: 401 means the token no longer works, 409 that the branch moved under us. */
export class StoreError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Store = {
  /** The content files as they are now. */
  read(): Promise<Snapshot>;
  /**
   * Saves new text for some files as one commit on top of `snapshot`, and returns the new commit.
   * Fails with a 409 StoreError when the branch has moved since `snapshot` was read.
   * `images` are new files, by repo path, each given as the SHA `upload` returned for its bytes.
   */
  write(changes: Record<string, string>, images: Record<string, string>, message: string, snapshot: Snapshot): Promise<string>;
  /** Stores an image's bytes without adding it to the branch, and returns their git blob SHA. */
  upload(bytes: Uint8Array): Promise<string>;
  /** Answers with an image in a media folder, for the editor's previews. */
  image(path: string): Promise<Response>;
};

const filesOf = (config: CmsConfig) => Object.values(config.collections).map((collection) => collection.file);

/** The folders images are kept in, each with a slash at the end. */
export const mediaFolders = (config: CmsConfig) => [
  ...new Set(Object.values(config.collections).flatMap((c) => (c.mediaFolder ? [`${c.mediaFolder.replace(/\/$/, '')}/`] : []))),
];

const IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
};
const typeOf = (path: string) => IMAGE_TYPES[path.split('.').pop()!.toLowerCase()];

/** Whether `path` is an image directly in one of the media folders. */
export const isMedia = (config: CmsConfig, path: string) =>
  mediaFolders(config).some((folder) => path.startsWith(folder) && !path.slice(folder.length).includes('/')) &&
  !path.includes('..') &&
  typeOf(path) !== undefined;

// ---------------------------------------------------------------------------------------------

export function localStore(config: CmsConfig): Store {
  const root = process.cwd();
  // Uploaded images wait here until they are saved with the content.
  const uploads = join(tmpdir(), 'another-github-cms-uploads');
  return {
    async read() {
      const files: Snapshot['files'] = {};
      for (const file of filesOf(config)) {
        const text = await readFile(join(root, file), 'utf8');
        files[file] = { sha: await blobSha(text), text };
      }
      const media: string[] = [];
      for (const folder of mediaFolders(config)) {
        const names = await readdir(join(root, folder)).catch(() => []);
        media.push(...names.map((name) => folder + name).filter((path) => isMedia(config, path)));
      }
      return { commit: 'local', files, media };
    },
    async write(changes, images) {
      for (const [path, sha] of Object.entries(images)) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await copyFile(join(uploads, sha), join(root, path));
      }
      for (const [file, text] of Object.entries(changes)) await writeFile(join(root, file), text);
      return 'local';
    },
    async upload(bytes) {
      const sha = await blobSha(bytes);
      await mkdir(uploads, { recursive: true });
      await writeFile(join(uploads, sha), bytes);
      return sha;
    },
    async image(path) {
      const bytes = await readFile(join(root, path)).catch(() => undefined);
      if (!bytes) return new Response(null, { status: 404 });
      return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': typeOf(path), 'Cache-Control': 'private, max-age=60' } });
    },
  };
}

// ---------------------------------------------------------------------------------------------

type Tree = { sha: string; truncated: boolean; tree: { path: string; type: string; sha: string }[] };

export function githubStore(config: CmsConfig, session: Session): Store {
  const repo = `${API}/repos/${config.repo}`;

  async function github<T>(path: string, init: { method?: string; body?: unknown; raw?: boolean } = {}): Promise<T> {
    const response = await fetch(`${repo}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Accept: init.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        Authorization: `Bearer ${session.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'another-github-cms',
        ...(init.body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new StoreError(response.status, `GitHub ${response.status} for ${path}: ${detail.slice(0, 200)}`);
    }
    return (init.raw ? response.text() : response.json()) as Promise<T>;
  }

  /** The branch's newest commit, and where each content file is in it. */
  async function head() {
    const ref = await github<{ object: { sha: string } }>(`/git/ref/heads/${config.branch}`);
    const commit = ref.object.sha;
    const tree = await github<Tree>(`/git/trees/${commit}?recursive=1`);
    const shas = new Map(tree.tree.filter((item) => item.type === 'blob').map((item) => [item.path, item.sha]));
    return { commit, tree: tree.sha, shas };
  }

  return {
    async read() {
      const { commit, shas } = await head();
      const files: Snapshot['files'] = {};
      await Promise.all(
        filesOf(config).map(async (file) => {
          const sha = shas.get(file);
          if (!sha) throw new StoreError(404, `${file} is not in ${config.repo} on ${config.branch}`);
          files[file] = { sha, text: await github<string>(`/git/blobs/${sha}`, { raw: true }) };
        }),
      );
      const media = [...shas.keys()].filter((path) => isMedia(config, path));
      return { commit, files, media };
    },

    // One commit for every file, made with the Git Data API: a tree on top of the old one, a commit
    // pointing at it, and then the branch is moved. GitHub refuses the move if the branch is no
    // longer at `snapshot.commit`, so nothing is ever overwritten.
    async write(changes, images, message, snapshot) {
      const base = await github<{ tree: { sha: string } }>(`/git/commits/${snapshot.commit}`);
      const tree = await github<{ sha: string }>('/git/trees', {
        method: 'POST',
        body: {
          base_tree: base.tree.sha,
          tree: [
            ...Object.entries(changes).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
            ...Object.entries(images).map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha })),
          ],
        },
      });
      const commit = await github<{ sha: string }>('/git/commits', {
        method: 'POST',
        body: { message, tree: tree.sha, parents: [snapshot.commit] },
      });
      try {
        await github(`/git/refs/heads/${config.branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
      } catch (error) {
        if (error instanceof StoreError && error.status === 422) throw new StoreError(409, 'The branch has moved');
        throw error;
      }
      return commit.sha;
    },

    // A blob that no commit points at yet. If the editor never publishes, GitHub clears it away.
    async upload(bytes) {
      const blob = await github<{ sha: string }>('/git/blobs', {
        method: 'POST',
        body: { content: Buffer.from(bytes).toString('base64'), encoding: 'base64' },
      });
      return blob.sha;
    },

    // The repo may be private, so the browser can't fetch the file itself. GitHub gives a short-lived
    // address for it, and the browser is sent there: the image never passes through this function.
    async image(path) {
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      const file = await github<{ download_url: string | null }>(`/contents/${encoded}?ref=${encodeURIComponent(config.branch)}`);
      if (!file.download_url) return new Response(null, { status: 404 });
      return new Response(null, { status: 302, headers: { Location: file.download_url, 'Cache-Control': 'private, max-age=60' } });
    },
  };
}
