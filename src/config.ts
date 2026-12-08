/**
 * A site's CMS configuration: where its content files are and which fields their records have.
 * Content comes in two shapes only, a collection and a singleton.
 */
import type { Fields } from './fields.js';

type Shared = {
  /** Name in the editor, e.g. "Artworks". */
  label: string;
  /** The JSON file, from the repo root, e.g. "content/artworks.json". */
  file: string;
  /** Where this content's images are stored, from the repo root. Needed when it has image fields. */
  mediaFolder?: string;
  /** Keys in the file that have no field here are kept as they are. */
  fields: Fields;
};

/**
 * One JSON file holding a list of records. Every record has an `id`: lowercase letters, numbers and
 * dashes, made from its title when it is created and not changed afterwards.
 */
export type Collection = Shared & {
  kind: 'collection';
  /** What one record is called, e.g. "Artwork". */
  singular: string;
  /** The key of the field that names a record. */
  title: string;
  /** The order of the records in the file means something, so the editor offers reordering. */
  ordered?: boolean;
  /** Shown when a record is created, explaining what its id is used for. */
  idHint?: string;
};

/** One JSON file holding one object, e.g. a page or the site's settings. */
export type Singleton = Shared & { kind: 'singleton' };

export type CmsConfig = {
  /** Where the editor's sign-in and content routes live, e.g. "/cms". */
  basePath: string;
  /** The GitHub repository, "owner/name". */
  repo: string;
  /** The branch that is read from and published to. */
  branch: string;
  /**
   * Optional: a module of the site, from the project root, whose default export checks content with
   * the site's own schema: `(files: Record<path, parsed JSON>) => Issue[]`. It runs in the editor
   * before publishing and again on the server, so it must work in both.
   */
  validate?: string;
  collections: Record<string, Collection | Singleton>;
};

export const collection = (options: Omit<Collection, 'kind'>): Collection => ({ kind: 'collection', ...options });
export const singleton = (options: Omit<Singleton, 'kind'>): Singleton => ({ kind: 'singleton', ...options });

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Checks the configuration for mistakes that would otherwise only show up while editing. */
export function defineCms(config: CmsConfig): CmsConfig {
  const problems: string[] = [];
  if (!/^\/[a-z0-9-]+$/.test(config.basePath)) problems.push(`basePath "${config.basePath}" must look like "/name"`);
  if (!/^[^/\s]+\/[^/\s]+$/.test(config.repo)) problems.push(`repo "${config.repo}" must be "owner/name"`);

  const files = new Map<string, string>();
  for (const [name, entry] of Object.entries(config.collections)) {
    if (!ID.test(name)) problems.push(`"${name}" must be lowercase letters, numbers and dashes`);
    if (!entry.file.endsWith('.json')) problems.push(`${name}: "${entry.file}" must be a .json file`);
    const other = files.get(entry.file);
    if (other) problems.push(`${name} and ${other} both use ${entry.file}`);
    files.set(entry.file, name);

    if (entry.kind === 'collection') {
      if ('id' in entry.fields) problems.push(`${name}: "id" is added by the CMS, leave it out of the fields`);
      if (entry.fields[entry.title]?.type !== 'text') problems.push(`${name}: title "${entry.title}" must be a text field`);
    }
    checkFields(name, entry.fields, config, Boolean(entry.mediaFolder), problems);
  }

  if (problems.length) throw new Error(`CMS configuration:\n- ${problems.join('\n- ')}`);
  return config;
}

function checkFields(path: string, fields: Fields, config: CmsConfig, hasMedia: boolean, problems: string[]) {
  for (const [key, field] of Object.entries(fields)) check(`${path}.${key}`, field);

  function check(at: string, field: Fields[string]) {
    if (field.type === 'reference' && config.collections[field.collection]?.kind !== 'collection') {
      problems.push(`${at}: "${field.collection}" is not a collection`);
    }
    if (field.type === 'image' && !hasMedia) problems.push(`${at}: an image field needs a mediaFolder`);
    if (field.type === 'object') checkFields(at, field.fields, config, hasMedia, problems);
    if (field.type === 'list') check(`${at}[]`, field.item);
  }
}
