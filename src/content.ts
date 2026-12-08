/**
 * What the server and the editor both need to know about content: how a file is written, how a
 * value inside it is reached, and the checks that follow from the field definitions alone.
 */
import type { CmsConfig } from './config.js';
import type { Field, Fields } from './fields.js';

/** One content file as it is in the repo: its text and its git blob SHA. */
export type FileState = { sha: string; text: string };

/** The content files at one commit, and the paths of the images in the media folders. */
export type Snapshot = { commit: string; files: Record<string, FileState>; media: string[] };

/** Something wrong with a value. `path` leads from the top of the file to the value. */
export type Issue = { file: string; path: (string | number)[]; message: string };

export type Path = (string | number)[];

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Whether `value` can be a record's id: lowercase letters, numbers and dashes. */
export const isId = (value: string) => ID.test(value);

/** "Blå Prøve (final)" → "blaa-proeve-final". Letters with marks lose them; æ, ø and å are spelled out. */
export function slugify(text: string): string {
  const spelled: Record<string, string> = { æ: 'ae', ø: 'oe', å: 'aa', ß: 'ss' };
  return text
    .toLowerCase()
    .replace(/[æøåß]/g, (letter) => spelled[letter])
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Where the records of other collections (or its own) refer to the record `id` of `target`. */
export function referencesTo(config: CmsConfig, data: Record<string, unknown>, target: string, id: string) {
  const found: { collection: string; id?: string }[] = [];
  const uses = (field: Field, value: unknown): boolean => {
    if (field.type === 'reference') return field.collection === target && (Array.isArray(value) ? value.includes(id) : value === id);
    if (field.type === 'object') return isRecord(value) && Object.entries(field.fields).some(([key, child]) => uses(child, value[key]));
    if (field.type === 'list') return Array.isArray(value) && value.some((item) => uses(field.item, item));
    return false;
  };
  for (const [name, collection] of Object.entries(config.collections)) {
    const records = collection.kind === 'collection' ? data[name] : [data[name]];
    for (const record of Array.isArray(records) ? records : []) {
      if (!isRecord(record) || (name === target && record.id === id)) continue;
      if (Object.entries(collection.fields).some(([key, field]) => uses(field, record[key]))) {
        found.push({ collection: name, id: collection.kind === 'collection' ? (record.id as string) : undefined });
      }
    }
  }
  return found;
}

/** How every content file is written: two-space JSON with a final newline. */
export const serialize = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;

/** The SHA git gives a file with this text, so a file can be compared without sending it. */
export async function blobSha(content: string | Uint8Array): Promise<string> {
  const body = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const header = new TextEncoder().encode(`blob ${body.length}\0`);
  const bytes = new Uint8Array(header.length + body.length);
  bytes.set(header);
  bytes.set(body, header.length);
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** What an uploaded image may be called: a slug and the format the editor saved it in. */
export const IMAGE_NAME = /^[a-z0-9]+(-[a-z0-9]+)*\.(webp|jpg)$/;

/**
 * Image fields hold a path relative to the content file ("./images/artworks/a.jpg"), as Astro
 * expects. This gives the path from the repo root, or nothing when it leads out of the repo.
 */
export function repoPath(file: string, value: string): string | undefined {
  const parts = file.split('/').slice(0, -1);
  for (const part of value.split('/')) {
    if (part === '' || part === '.') continue;
    if (part !== '..') parts.push(part);
    else if (!parts.length) return undefined;
    else parts.pop();
  }
  return parts.join('/');
}

/** The other way: how a content file refers to an image at `path` in the repo. */
export function relativePath(file: string, path: string): string {
  const from = file.split('/').slice(0, -1);
  const to = path.split('/');
  let shared = 0;
  while (shared < from.length && from[shared] === to[shared]) shared++;
  const up = from.length - shared;
  return `${up ? '../'.repeat(up) : './'}${to.slice(shared).join('/')}`;
}

/** The repo paths of every image the content of one collection refers to. */
export function imagesIn(collection: { file: string; fields: Fields }, data: unknown): string[] {
  const found: string[] = [];
  const walk = (field: Field, value: unknown) => {
    if (field.type === 'image' && typeof value === 'string') {
      const path = repoPath(collection.file, value);
      if (path) found.push(path);
    } else if (field.type === 'object' && isRecord(value)) {
      for (const [key, child] of Object.entries(field.fields)) walk(child, value[key]);
    } else if (field.type === 'list' && Array.isArray(value)) {
      for (const item of value) walk(field.item, item);
    }
  };
  for (const record of Array.isArray(data) ? data : [data]) {
    if (isRecord(record)) for (const [key, field] of Object.entries(collection.fields)) walk(field, record[key]);
  }
  return found;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Nothing to store: an empty optional field is left out of the file. */
export const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

export function getAt(data: unknown, path: Path): unknown {
  let value = data;
  for (const key of path) {
    if (Array.isArray(value) && typeof key === 'number') value = value[key];
    else if (isRecord(value)) value = value[key];
    else return undefined;
  }
  return value;
}

/** A copy of `data` with the value at `path` replaced. `undefined` removes an object's key. */
export function setAt(data: unknown, path: Path, value: unknown): unknown {
  if (path.length === 0) return value;
  const [key, ...rest] = path;
  if (typeof key === 'number') {
    const copy = Array.isArray(data) ? [...data] : [];
    copy[key] = setAt(copy[key], rest, value);
    return copy;
  }
  const copy: Record<string, unknown> = isRecord(data) ? { ...data } : {};
  const next = setAt(copy[key], rest, value);
  if (next === undefined) delete copy[key];
  else copy[key] = next;
  return copy;
}

/** What a new, untouched value of this field is. */
export function defaultFor(field: Field): unknown {
  switch (field.type) {
    case 'text':
    case 'number':
    case 'boolean':
    case 'select':
      return field.default;
    case 'object':
      return Object.fromEntries(
        Object.entries(field.fields)
          .map(([key, child]) => [key, defaultFor(child)] as const)
          .filter(([, value]) => value !== undefined),
      );
    default:
      return undefined;
  }
}

/**
 * Checks content against the field definitions: required fields, types, patterns, choices, and
 * references that point at nothing. `data` is the parsed content of each collection, by its name
 * in the configuration. With `media`, the repo paths of the images that exist, an image field that
 * points at none of them is an issue too. A site's own schema can check more (see `validate` in the
 * configuration).
 */
export function check(config: CmsConfig, data: Record<string, unknown>, media?: Set<string>): Issue[] {
  const issues: Issue[] = [];
  let file = '';
  const idsOf = (name: string) =>
    new Set((Array.isArray(data[name]) ? (data[name] as unknown[]) : []).map((record) => (isRecord(record) ? record.id : undefined)));

  for (const [name, collection] of Object.entries(config.collections)) {
    const value = data[name];
    if (value === undefined) continue;
    const add = (path: Path, message: string) => issues.push({ file: collection.file, path, message });
    file = collection.file;

    if (collection.kind === 'singleton') {
      if (isRecord(value)) fields(collection.fields, value, [], add);
      else add([], 'Must be an object');
      continue;
    }

    if (!Array.isArray(value)) {
      add([], 'Must be a list');
      continue;
    }
    const seen = new Set<unknown>();
    value.forEach((record, index) => {
      if (!isRecord(record)) return add([index], 'Must be an object');
      if (typeof record.id !== 'string' || !ID.test(record.id)) add([index, 'id'], 'Lowercase letters, numbers and dashes');
      else if (seen.has(record.id)) add([index, 'id'], 'Another entry already has this id');
      seen.add(record.id);
      fields(collection.fields, record, [index], add);
    });
  }
  return issues;

  function fields(defined: Fields, record: Record<string, unknown>, at: Path, add: (path: Path, message: string) => void) {
    for (const [key, field] of Object.entries(defined)) one(field, record[key], [...at, key], add);
  }

  function one(field: Field, value: unknown, at: Path, add: (path: Path, message: string) => void) {
    if (isEmpty(value)) {
      const hasDefault = 'default' in field && field.default !== undefined;
      if (!field.optional && !hasDefault && field.type !== 'boolean') add(at, 'This is needed');
      return;
    }
    switch (field.type) {
      case 'text':
      case 'image':
      case 'date': {
        if (typeof value !== 'string') return add(at, 'Must be text');
        if (field.type === 'date' && Number.isNaN(Date.parse(value))) add(at, 'Must be a date');
        if (field.type === 'image' && media) {
          const path = repoPath(file, value);
          if (!path || !media.has(path)) add(at, 'This image is not there. Choose it again.');
        }
        if (field.type === 'text' && field.pattern && !new RegExp(field.pattern[0]).test(value)) add(at, field.pattern[1]);
        return;
      }
      case 'number': {
        if (typeof value !== 'number' || !Number.isFinite(value)) return add(at, 'Must be a number');
        if (field.integer && !Number.isInteger(value)) add(at, 'Must be a whole number');
        if (field.min !== undefined && value < field.min) add(at, `Must be at least ${field.min}`);
        return;
      }
      case 'boolean':
        if (typeof value !== 'boolean') add(at, 'Must be on or off');
        return;
      case 'select': {
        const allowed = new Set(field.options.map((option) => option.value));
        for (const chosen of field.multiple && Array.isArray(value) ? value : [value]) {
          if (!allowed.has(chosen as string)) add(at, `"${String(chosen)}" is not one of the choices`);
        }
        return;
      }
      case 'reference': {
        const ids = idsOf(field.collection);
        for (const id of field.multiple && Array.isArray(value) ? value : [value]) {
          if (!ids.has(id)) add(at, `"${String(id)}" does not exist`);
        }
        return;
      }
      case 'object':
        if (isRecord(value)) fields(field.fields, value, at, add);
        else add(at, 'Must be an object');
        return;
      case 'list': {
        if (!Array.isArray(value)) return add(at, 'Must be a list');
        if (field.min !== undefined && value.length < field.min) add(at, `At least ${field.min} needed`);
        value.forEach((item, index) => one(field.item, item, [...at, index], add));
      }
    }
  }
}

/** The collection each content file belongs to. */
export const collectionByFile = (config: CmsConfig) =>
  new Map(Object.entries(config.collections).map(([name, collection]) => [collection.file, name]));
