/**
 * The working copy: the content as the editor has changed it, not yet published.
 *
 * It starts as the files from the repo. Edits change this copy only. It is kept in the browser
 * (IndexedDB), so it survives going to another page, a reload and a closed tab, until Publish
 * commits it or Discard throws it away.
 */
import config from 'virtual:another-github-cms/config';
import validate from 'virtual:another-github-cms/validate';
import type { Collection, Singleton } from '../../config.js';
import { check, defaultFor, getAt, imagesIn, isId, referencesTo, isRecord, relativePath, repoPath, serialize, setAt, type Issue, type Path, type Snapshot } from '../../content.js';
import { prepare, slug } from './images.js';

export type EntryRef = { collection: string; id?: string };
export type Notice = { kind: 'info' | 'error'; text: string };

export type State = {
  status: 'loading' | 'ready' | 'signed-out' | 'failed';
  /** The files as they are in the repo. */
  base: Snapshot | null;
  /** The parsed content of each collection as it is in the repo, by collection name. */
  original: Record<string, unknown>;
  /** The same, with the editor's changes. */
  data: Record<string, unknown>;
  /** For each collection changed here: the SHA its file had in the repo when the changes began. */
  editedFrom: Record<string, string>;
  /** Collections that changed in the repo after the editor started changing them here. */
  stale: string[];
  /** Images chosen here and not yet published, by the path they will have in the repo. */
  uploads: Record<string, Blob>;
  /** What the panel shows: an entry's form, a collection's list, or nothing. */
  open: EntryRef | null;
  issues: Issue[];
  publishing: boolean;
  notice: Notice | null;
};

let state: State = {
  status: 'loading',
  base: null,
  original: {},
  data: {},
  editedFrom: {},
  stale: [],
  uploads: {},
  open: null,
  issues: [],
  publishing: false,
  notice: null,
};

const listeners = new Set<() => void>();
export const getState = () => state;
export const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));

function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export const collections = config.collections as Record<string, Collection | Singleton>;
const CONTENT_URL = `${config.basePath}/content`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// --- Kept in the browser --------------------------------------------------------------------

type Saved = Record<string, { sha: string; data: unknown }>;
const SAVED_KEY = `working-copy:${config.repo}:${config.branch}`;

const database = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('another-github-cms', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kv');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const UPLOADS_KEY = `uploads:${config.repo}:${config.branch}`;

/** Reads what is kept under `key`, or with a `value`, keeps that instead. */
async function keep<T>(key: string, value?: T): Promise<T | undefined> {
  try {
    const db = await database();
    const store = db.transaction('kv', value ? 'readwrite' : 'readonly').objectStore('kv');
    const request = value ? store.put(value, key) : store.get(key);
    return await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(value ? undefined : (request.result as T | undefined));
      request.onerror = () => reject(request.error);
    });
  } catch {
    // Private windows may refuse storage. Editing still works, for as long as the page is open.
    return undefined;
  }
}

const saved = (value?: Saved) => keep(SAVED_KEY, value);
const savedUploads = (value?: Record<string, Blob>) => keep(UPLOADS_KEY, value);

let saveTimer: number | undefined;
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const changed: Saved = {};
    for (const name of changedCollections(state)) {
      changed[name] = { sha: state.editedFrom[name], data: state.data[name] };
    }
    void saved(changed);
  }, 250);
}

// --- Reading ---------------------------------------------------------------------------------

export const changedCollections = (s: State) =>
  Object.keys(collections).filter((name) => !same(s.data[name], s.original[name]));

/** Every entry that differs from the repo. A collection whose order changed counts once more. */
export function changedEntries(s: State): EntryRef[] {
  const changed: EntryRef[] = [];
  for (const name of changedCollections(s)) {
    const now = s.data[name];
    const before = s.original[name];
    if (!Array.isArray(now) || !Array.isArray(before)) {
      changed.push({ collection: name });
      continue;
    }
    const earlier = new Map(before.map((record) => [record.id, record]));
    for (const record of now) if (!same(record, earlier.get(record.id))) changed.push({ collection: name, id: record.id });
    const ids = new Set(now.map((record) => record.id));
    for (const record of before) if (!ids.has(record.id)) changed.push({ collection: name, id: record.id });
    const kept = (list: { id: string }[], other: Set<unknown>) => list.map((r) => r.id).filter((id) => other.has(id));
    if (!same(kept(now, new Set(earlier.keys())), kept(before, ids))) changed.push({ collection: name });
  }
  return changed;
}

/** Where an entry is in its collection's data: its index for a record, nothing for a singleton. */
export function entryPath(s: State, ref: EntryRef): Path | undefined {
  const data = s.data[ref.collection];
  if (collections[ref.collection]?.kind !== 'collection') return ref.id === undefined ? [] : undefined;
  const index = Array.isArray(data) ? data.findIndex((record) => isRecord(record) && record.id === ref.id) : -1;
  return index < 0 ? undefined : [index];
}

export function entryValue(s: State, ref: EntryRef): Record<string, unknown> | undefined {
  const path = entryPath(s, ref);
  const value = path && getAt(s.data[ref.collection], path);
  return isRecord(value) ? value : undefined;
}

/** What an entry is called in lists and headings. */
export function entryTitle(s: State, ref: EntryRef): string {
  const collection = collections[ref.collection];
  if (collection.kind === 'singleton') return collection.label;
  const title = entryValue(s, ref)?.[collection.title];
  return typeof title === 'string' && title ? title : (ref.id ?? collection.singular);
}

/** The issues of one entry, with paths that start at the entry rather than at the file. */
export function entryIssues(s: State, ref: EntryRef): Issue[] {
  const path = entryPath(s, ref);
  if (!path) return [];
  const file = collections[ref.collection].file;
  return s.issues
    .filter((issue) => issue.file === file && path.every((key, index) => issue.path[index] === key))
    .map((issue) => ({ ...issue, path: issue.path.slice(path.length) }));
}

// --- Actions ---------------------------------------------------------------------------------

async function request(init?: RequestInit) {
  const response = await fetch(CONTENT_URL, { ...init, headers: { 'Content-Type': 'application/json' } });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: response.status, body };
}

const parse = (snapshot: Snapshot) =>
  Object.fromEntries(Object.entries(collections).map(([name, c]) => [name, JSON.parse(snapshot.files[c.file].text)]));

/** Loads the content from the repo and puts the changes kept in the browser back on top. */
export async function load() {
  try {
    const [{ status, body }, kept, uploads = {}] = await Promise.all([request(), saved(), savedUploads()]);
    if (status === 401) return update({ status: 'signed-out' });
    if (status !== 200) throw new Error(String(body.error ?? `The content could not be loaded (${status})`));

    const base = body as unknown as Snapshot;
    const original = parse(base);
    const data = { ...original };
    const stale: string[] = [];
    const editedFrom: Record<string, string> = {};
    for (const [name, edit] of Object.entries(kept ?? {})) {
      if (!(name in collections) || same(edit.data, original[name])) continue;
      data[name] = edit.data;
      editedFrom[name] = edit.sha;
      if (edit.sha !== base.files[collections[name].file].sha) stale.push(name);
    }
    update({ status: 'ready', base, original, data, editedFrom, stale, uploads, notice: staleNotice(stale) });
  } catch (error) {
    update({ status: 'failed', notice: { kind: 'error', text: error instanceof Error ? error.message : String(error) } });
  }
}

const staleNotice = (stale: string[]): Notice | null =>
  stale.length
    ? {
        kind: 'error',
        text: `${stale.map((name) => collections[name].label).join(', ')} changed elsewhere after you started editing. Discard your changes to continue.`,
      }
    : null;

/** Changes one value of an entry. `path` starts at the entry. */
export function setValue(ref: EntryRef, path: Path, value: unknown) {
  const at = entryPath(state, ref);
  if (!at) return;
  change(ref.collection, setAt(state.data[ref.collection], [...at, ...path], value));
}

/** Puts new content for one collection in the working copy. */
function change(name: string, next: unknown, patch: Partial<State> = {}) {
  const from = state.editedFrom[name] ?? state.base!.files[collections[name].file].sha;
  update({
    data: { ...state.data, [name]: next },
    editedFrom: { ...state.editedFrom, [name]: from },
    issues: [],
    notice: staleNotice(state.stale),
    ...patch,
  });
  saveSoon();
}

const recordsOf = (s: State, name: string) => (Array.isArray(s.data[name]) ? (s.data[name] as Record<string, unknown>[]) : []);

/** What is wrong with `id` as the id of a new record in a collection, or nothing. */
export function idProblem(s: State, name: string, id: string): string | undefined {
  if (!id) return 'This is needed';
  if (!isId(id)) return 'Lowercase letters, numbers and dashes only';
  if (recordsOf(s, name).some((record) => record.id === id)) return 'Another entry already has this id';
  return undefined;
}

/**
 * Adds a record with its defaults and opens it. In a collection whose order matters it goes first:
 * the newest is usually wanted at the top, and it can be moved from there.
 */
export function addEntry(name: string, id: string, title: string) {
  const collection = collections[name];
  if (collection.kind !== 'collection' || idProblem(state, name, id)) return;
  const record: Record<string, unknown> = { id };
  for (const [key, field] of Object.entries(collection.fields)) {
    // An optional field starts out empty, even when it would have defaults once it is added.
    const value = key === collection.title ? title : field.optional ? undefined : defaultFor(field);
    if (value !== undefined) record[key] = value;
  }
  const records = recordsOf(state, name);
  change(name, collection.ordered ? [record, ...records] : [...records, record], { open: { collection: name, id } });
}

/** The entries that refer to this one. It can't be deleted while there are any. */
export const usedBy = (s: State, ref: EntryRef) => (ref.id === undefined ? [] : referencesTo(config, s.data, ref.collection, ref.id));

export function deleteEntry(ref: EntryRef) {
  if (ref.id === undefined || usedBy(state, ref).length) return;
  change(ref.collection, recordsOf(state, ref.collection).filter((record) => record.id !== ref.id), { open: { collection: ref.collection } });
}

/** Moves a record to another place in its collection. */
export function moveEntry(ref: EntryRef, to: number) {
  const records = [...recordsOf(state, ref.collection)];
  const from = records.findIndex((record) => record.id === ref.id);
  if (from < 0 || to < 0 || to >= records.length || from === to) return;
  records.splice(to, 0, ...records.splice(from, 1));
  change(ref.collection, records);
}

// --- Images ----------------------------------------------------------------------------------

/** Every image there is to point at: the ones in the repo and the ones chosen here. */
const mediaOf = (s: State) => new Set([...(s.base?.media ?? []), ...Object.keys(s.uploads)]);

/** The images chosen here that the content still uses. The rest were replaced or removed again. */
const usedUploads = (s: State) => {
  const used = new Set(Object.keys(collections).flatMap((name) => imagesIn(collections[name], s.data[name])));
  return Object.keys(s.uploads).filter((path) => used.has(path));
};

const objectUrls = new Map<Blob, string>();

/** An address the browser can show an image from: the copy held here, or the one in the repo. */
export function imageUrl(s: State, path: string): string {
  const blob = s.uploads[path];
  if (!blob) return `${config.basePath}/media?path=${encodeURIComponent(path)}`;
  if (!objectUrls.has(blob)) objectUrls.set(blob, URL.createObjectURL(blob));
  return objectUrls.get(blob)!;
}

/** The same for the value of an image field in `collection`. */
export function imageUrlOf(s: State, collection: string, value: string): string | undefined {
  const path = repoPath(collections[collection].file, value);
  return path && imageUrl(s, path);
}

/**
 * Prepares a chosen photo, keeps it in the browser and points the field at `path` to it. It goes
 * into the repo when the change is published.
 */
export async function chooseImage(ref: EntryRef, path: Path, file: File) {
  const collection = collections[ref.collection];
  const { blob, extension } = await prepare(file);
  const folder = collection.mediaFolder!.replace(/\/$/, '');
  const taken = mediaOf(state);
  const base = slug(file.name);
  let name = `${base}.${extension}`;
  for (let count = 2; taken.has(`${folder}/${name}`); count++) name = `${base}-${count}.${extension}`;

  const uploads = { ...state.uploads, [`${folder}/${name}`]: blob };
  update({ uploads });
  setValue(ref, path, relativePath(collection.file, `${folder}/${name}`));
  // Images the content no longer uses are not kept.
  const used = Object.fromEntries(usedUploads(state).map((key) => [key, state.uploads[key]]));
  update({ uploads: used });
  void savedUploads(used);
}

export const openEntry = (ref: EntryRef | null) => update({ open: ref });

export function discard() {
  update({ data: { ...state.original }, editedFrom: {}, stale: [], uploads: {}, issues: [], notice: null });
  void saved({});
  void savedUploads({});
}

/** Checks the changed content and commits it. Nothing is published if anything is wrong. */
export async function publish() {
  const { base } = state;
  const changed = changedCollections(state);
  if (!base || !changed.length || state.publishing) return;

  const fileOf = (name: string) => collections[name].file;
  const changedFiles = new Set(changed.map(fileOf));
  const byFile = Object.fromEntries(Object.keys(collections).map((name) => [fileOf(name), state.data[name]]));
  const issues = [...check(config, state.data, mediaOf(state)), ...validate(byFile)].filter((issue) => changedFiles.has(issue.file));
  if (issues.length) return showIssues(issues);

  update({ publishing: true, notice: null });
  try {
    // Each file is sent with the SHA it was edited from, so the server refuses one that has
    // changed in the repo since.
    const files = Object.fromEntries(
      changed.map((name) => [
        fileOf(name),
        { sha: state.editedFrom[name] ?? base.files[fileOf(name)].sha, text: serialize(state.data[name]) },
      ]),
    );
    // New images go up one at a time and only become files in the repo with the commit below.
    const images: Record<string, string> = {};
    for (const path of usedUploads(state)) {
      const response = await fetch(`${config.basePath}/upload`, { method: 'POST', body: state.uploads[path] });
      const answer = (await response.json().catch(() => ({}))) as { sha?: string; error?: string };
      if (response.status === 401) return update({ status: 'signed-out' });
      if (!response.ok || !answer.sha) throw new Error(answer.error ?? `${path.split('/').pop()} could not be uploaded (${response.status})`);
      images[path] = answer.sha;
    }
    const { status, body } = await request({ method: 'POST', body: JSON.stringify({ files, images }) });

    if (status === 200) {
      const published = body as { commit: string; files: Record<string, { sha: string }> };
      const next: Snapshot = { commit: published.commit, files: { ...base.files }, media: [...base.media, ...Object.keys(images)] };
      for (const [file, { sha }] of Object.entries(published.files)) next.files[file] = { sha, text: files[file].text };
      update({
        base: next,
        original: { ...state.data },
        editedFrom: {},
        stale: [],
        uploads: {},
        notice: { kind: 'info', text: 'Published. The site shows it in a minute or two.' },
      });
      void saved({});
      void savedUploads({});
    } else if (status === 401) {
      update({ status: 'signed-out' });
    } else if (status === 409) {
      const names = Object.keys(collections).filter((name) => (body.conflicts as string[]).includes(fileOf(name)));
      update({ stale: names, notice: staleNotice(names) });
    } else if (status === 422) {
      showIssues(body.issues as Issue[]);
    } else {
      throw new Error(String(body.error ?? `Publishing did not work (${status})`));
    }
  } catch (error) {
    update({ notice: { kind: 'error', text: error instanceof Error ? error.message : String(error) } });
  } finally {
    update({ publishing: false });
  }
}

/** Shows what is wrong, and opens the first entry that has a problem. */
function showIssues(issues: Issue[]) {
  const first = issues[0];
  const name = Object.keys(collections).find((key) => collections[key].file === first.file)!;
  const record = collections[name].kind === 'collection' ? getAt(state.data[name], [first.path[0]]) : undefined;
  update({
    issues,
    open: { collection: name, id: isRecord(record) ? (record.id as string) : undefined },
    notice: { kind: 'error', text: `Not published: ${issues.length === 1 ? 'one thing needs' : 'some things need'} fixing first.` },
  });
}
