/**
 * Field types: how a record is described to the editor. The editor builds its forms from these and
 * runs the basic checks they imply (required, min, pattern, a reference that points at nothing).
 * A site's own schema stays the full contract for its content.
 */

type Common = {
  /** Shown above the input. Defaults to the field's key. */
  label?: string;
  /** A line of help under the input. */
  hint?: string;
  /** May be left empty. Empty optional fields are left out of the file. */
  optional?: boolean;
};

/** A value with the label the editor shows for it. */
export type Option = { value: string; label: string };

export type TextField = Common & {
  type: 'text';
  multiline?: boolean;
  /** A regular expression the value must match, and the message shown when it doesn't. */
  pattern?: [expression: string, message: string];
  default?: string;
};
export type NumberField = Common & { type: 'number'; integer?: boolean; min?: number; default?: number };
export type BooleanField = Common & { type: 'boolean'; default?: boolean };
export type SelectField = Common & { type: 'select'; options: Option[]; multiple?: boolean; default?: string };
/** A calendar date, stored as "YYYY-MM-DD". */
export type DateField = Common & { type: 'date' };
/** The id of a record in another collection, or a list of ids with `multiple`. */
export type ReferenceField = Common & { type: 'reference'; collection: string; multiple?: boolean };
/** A file in the collection's media folder, stored as a path relative to the content file. */
export type ImageField = Common & { type: 'image' };
export type ObjectField = Common & { type: 'object'; fields: Fields };
export type ListField = Common & {
  type: 'list';
  item: Field;
  min?: number;
  /** What one item is called, e.g. "image" for "Add image". */
  itemLabel?: string;
  /** The key of the item field that names it in the collapsed list. */
  summary?: string;
};

export type Field =
  | TextField
  | NumberField
  | BooleanField
  | SelectField
  | DateField
  | ReferenceField
  | ImageField
  | ObjectField
  | ListField;

export type Fields = Record<string, Field>;

type Options<F extends Field, Omitted extends string = never> = Omit<F, 'type' | Omitted>;

const sentence = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ');

export const text = (options: Options<TextField> = {}): TextField => ({ type: 'text', ...options });
export const number = (options: Options<NumberField> = {}): NumberField => ({ type: 'number', ...options });
export const boolean = (options: Options<BooleanField> = {}): BooleanField => ({ type: 'boolean', ...options });
export const date = (options: Options<DateField> = {}): DateField => ({ type: 'date', ...options });
export const image = (options: Options<ImageField> = {}): ImageField => ({ type: 'image', ...options });

/** Values are shown as sentences ("private-collection" → "Private collection") unless given a label. */
export const select = (
  options: readonly (string | Option)[],
  rest: Options<SelectField, 'options'> = {},
): SelectField => ({
  type: 'select',
  options: options.map((option) => (typeof option === 'string' ? { value: option, label: sentence(option) } : option)),
  ...rest,
});

export const reference = (collection: string, options: Options<ReferenceField, 'collection'> = {}): ReferenceField => ({
  type: 'reference',
  collection,
  ...options,
});

export const object = (fields: Fields, options: Options<ObjectField, 'fields'> = {}): ObjectField => ({
  type: 'object',
  fields,
  ...options,
});

export const list = (item: Field, options: Options<ListField, 'item'> = {}): ListField => ({
  type: 'list',
  item,
  ...options,
});
