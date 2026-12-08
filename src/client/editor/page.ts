/**
 * The link between the working copy and the page: which entry an element shows, and the text
 * fields that can be typed into where they stand.
 */
import { getAt, repoPath } from '../../content.js';
import { collections, entryValue, getState, imageUrl, setValue, type EntryRef, type State } from './store.js';

/** The entry an element marked with `data-cms-entry` shows. */
export function refOf(element: Element): EntryRef | undefined {
  const [collection, ...id] = (element.getAttribute('data-cms-entry') ?? '').split('/');
  if (!(collection in collections)) return undefined;
  return collections[collection].kind === 'collection' ? { collection, id: id.join('/') } : { collection };
}

const pathOf = (element: Element) =>
  (element.getAttribute('data-cms-field') ?? '').split('.').map((key) => (/^\d+$/.test(key) ? Number(key) : key));

const bound = new WeakSet<Element>();

/**
 * Makes every marked text field on the page editable, and shows the working copy's text in it:
 * after an edit in the panel, or on a page that was built before the change.
 */
export function syncPage() {
  const state = getState();
  for (const element of document.querySelectorAll<HTMLElement>('[data-cms-field]')) {
    const owner = element.closest('[data-cms-entry]');
    const ref = owner && refOf(owner);
    const entry = ref && entryValue(state, ref);
    if (!ref || !entry) continue;

    const value = getAt(entry, pathOf(element));
    if (element instanceof HTMLImageElement) {
      if (typeof value === 'string') syncImage(element, state, repoPath(collections[ref.collection].file, value));
      continue;
    }
    if (typeof value === 'string' && element !== document.activeElement && element.textContent !== value) {
      element.textContent = value;
    }
    if (bound.has(element)) continue;
    bound.add(element);

    element.setAttribute('contenteditable', 'plaintext-only');
    element.setAttribute('spellcheck', 'true');
    element.addEventListener('input', () => setValue(ref, pathOf(element), element.textContent ?? ''));
    // One line of text: Enter finishes it instead of adding a line.
    element.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') (event.preventDefault(), element.blur());
    });
    // A field inside a link is typed into, not followed.
    element.addEventListener('click', (event) => event.preventDefault());
  }
}

/** What an <img> and the <source>s beside it were built with, so they can be put back. */
const built = new WeakMap<HTMLImageElement, { src: string; srcset: string | null; sources: [HTMLSourceElement, string | null][] }>();

/**
 * Shows the image the working copy points at when the page was built with another one: a picture
 * chosen a moment ago, or one published while the new build is still on its way.
 */
function syncImage(img: HTMLImageElement, state: State, path: string | undefined) {
  const builtWith = img.getAttribute('data-cms-image');
  const before = built.get(img);
  if (!path || !builtWith || path === builtWith) {
    if (!before) return;
    for (const [source, srcset] of before.sources) if (srcset !== null) source.setAttribute('srcset', srcset);
    if (before.srcset !== null) img.setAttribute('srcset', before.srcset);
    img.src = before.src;
    built.delete(img);
    return;
  }
  const url = imageUrl(state, path);
  if (before && img.getAttribute('src') === url) return;
  if (!before) {
    const sources = [...(img.parentElement instanceof HTMLPictureElement ? img.parentElement.querySelectorAll('source') : [])];
    built.set(img, {
      src: img.getAttribute('src') ?? '',
      srcset: img.getAttribute('srcset'),
      sources: sources.map((source) => [source, source.getAttribute('srcset')]),
    });
    // Without their own list of files, the browser falls back to the <img>.
    for (const source of sources) source.removeAttribute('srcset');
    img.removeAttribute('srcset');
  }
  img.src = url;
}
