/**
 * Markers: data attributes that tell the editor which record an element shows. Visitors download
 * them, and nothing reads them unless an editor is signed in.
 *
 *   <article {...entry('artworks', artwork.id)}>
 *     <h1 {...field('title')}>{artwork.title}</h1>
 */

/** Marks an element as showing one record of a collection, or a singleton when no id is given. */
export function entry(collection: string, id?: string) {
  return { 'data-cms-entry': id === undefined ? collection : `${collection}/${id}` };
}

/**
 * Marks an element whose text is exactly one field's value, so it can be typed into on the page.
 * It belongs to the nearest `entry()` around it. Paths reach into lists and objects:
 * "items.2.title".
 */
export function field(path: string) {
  return { 'data-cms-field': path };
}

/**
 * Marks an <img> as showing an image field, so the editor can show a newly chosen picture in its
 * place. `src` is the image as Astro gives it for an `image()` field of a content collection.
 *
 *   <Picture src={work.image.src} alt={work.image.alt} {...picture('images.0.src', work.image.src)} />
 */
export function picture(path: string, src: object) {
  // Astro keeps the file the image came from. The editor compares it with the field's value to
  // know whether the page was built with the image the content now points at.
  const root = `${process.cwd().replaceAll('\\', '/')}/`;
  const file = (src as { fsPath?: string }).fsPath?.replaceAll('\\', '/');
  return {
    'data-cms-field': path,
    'data-cms-image': file?.startsWith(root) ? file.slice(root.length) : '',
  };
}
