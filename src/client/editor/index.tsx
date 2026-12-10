/** @jsxImportSource preact */
/**
 * The editing layer, drawn on top of the real page for a signed-in editor: the top bar, the outline
 * and Edit button over whatever the pointer is on, and the panel with an entry's form.
 */
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import config from 'virtual:another-github-cms/config';
import type { Collection } from '../../config.js';
import { slugify } from '../../content.js';
import { LOCAL_LOGIN } from '../../cookies.js';
import { FieldsForm } from './Form.js';
import { refOf, syncPage } from './page.js';
import {
  addEntry,
  changedEntries,
  collections,
  deleteEntry,
  discard,
  entryIssues,
  entryTitle,
  entryValue,
  getState,
  idProblem,
  load,
  moveEntry,
  openEntry,
  publish,
  setValue,
  subscribe,
  usedBy,
  type EntryRef,
  type State,
} from './store.js';
import { BAR_OPEN, INSTANT, MOVE_MS, NOTICE_OPEN, PAGE_STYLES, PANEL_OPEN, STYLES } from './styles.js';

function useStore(): State {
  const [state, setState] = useState(getState);
  useEffect(() => {
    // The store may have changed between the first render and now, before anything listened.
    setState(getState());
    return subscribe(() => setState(getState()));
  }, []);
  return state;
}

const here = () => encodeURIComponent(location.pathname + location.search);
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function Bar({ login, state }: { login: string; state: State }) {
  const local = login === LOCAL_LOGIN;
  const count = changedEntries(state).length;
  const ready = state.status === 'ready';
  return (
    <div class="bar" role="region" aria-label="Content editor">
      <span class="who">{local ? 'Editing the files on this computer' : `Editing as @${login}`}</span>
      <span class="count">
        {state.status === 'loading' && 'Loading…'}
        {state.status === 'signed-out' && 'Signed out'}
        {state.status === 'failed' && 'Not loaded'}
        {ready && (count ? plural(count, 'unpublished change', 'unpublished changes') : 'No changes')}
      </span>
      {state.status === 'signed-out' && (
        <a href={`${config.basePath}/login?to=${here()}`}>Sign in again</a>
      )}
      {ready && (
        <>
          <button type="button" onClick={() => openEntry(state.open && !state.open.id && !isSingleton(state.open) ? null : MENU)}>
            Content
          </button>
          <button
            type="button"
            disabled={!count || state.publishing}
            onClick={() => confirm(`Discard ${plural(count, 'unpublished change', 'unpublished changes')}?`) && discard()}
          >
            Discard
          </button>
          <button type="button" class="primary" disabled={!count || state.publishing || state.stale.length > 0} onClick={() => void publish()}>
            {state.publishing ? 'Publishing…' : local ? 'Save to files' : 'Publish'}
          </button>
        </>
      )}
      <a href={`${config.basePath}/logout?to=${here()}`} onClick={leave}>
        {local ? 'Stop editing' : 'Sign out'}
      </a>
    </div>
  );
}

/** The panel's list of everything there is to edit. */
const MENU: EntryRef = { collection: '' };
const isSingleton = (ref: EntryRef) => collections[ref.collection]?.kind === 'singleton';

/** The outline and Edit button over the marked entry the pointer is on. */
function Hover() {
  const [target, setTarget] = useState<{ ref: EntryRef; rect: DOMRect } | null>(null);
  useEffect(() => {
    const over = (event: PointerEvent) => {
      const element = event.target as Element | null;
      // Moving onto the editor itself (the Edit button) keeps the entry it belongs to.
      if (element?.closest('cms-editor')) return;
      const marked = element?.closest('[data-cms-entry]');
      const ref = marked && refOf(marked);
      setTarget(marked && ref ? { ref, rect: marked.getBoundingClientRect() } : null);
    };
    const clear = () => setTarget(null);
    document.addEventListener('pointerover', over);
    addEventListener('scroll', clear, true);
    addEventListener('resize', clear);
    return () => {
      document.removeEventListener('pointerover', over);
      removeEventListener('scroll', clear, true);
      removeEventListener('resize', clear);
    };
  }, []);
  if (!target) return null;

  const { ref, rect } = target;
  const collection = collections[ref.collection];
  const name = collection.kind === 'collection' ? collection.singular.toLowerCase() : collection.label;
  // Kept below the bar when the entry starts above it.
  const top = Math.max(rect.top, 44);
  return (
    <>
      <div class="outline" style={{ top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px` }} />
      <button type="button" class="edit" style={{ top: `${top}px`, left: `${rect.right}px` }} onClick={() => (openEntry(ref), setTarget(null))}>
        Edit {name}
      </button>
    </>
  );
}

function Panel({ state }: { state: State }) {
  const ref = state.open;
  if (!ref) return null;
  const collection = collections[ref.collection];
  const changed = changedEntries(state);
  const isChanged = (other: EntryRef) => changed.some((c) => c.collection === other.collection && c.id === other.id);
  const close = (
    <button type="button" class="quiet" onClick={() => openEntry(null)} aria-label="Close">
      ✕
    </button>
  );

  // Everything there is to edit.
  if (!collection) {
    const names = Object.keys(collections);
    const row = (name: string) => (
      <li key={name}>
        <button type="button" onClick={() => openEntry({ collection: name })}>
          {collections[name].label}
          {changed.some((c) => c.collection === name) && <span class="changed">Changed</span>}
        </button>
      </li>
    );
    return (
      <aside class="panel" aria-label="Content">
        <header>
          <h2>Content</h2>
          {close}
        </header>
        <div class="body list">
          <h3>Collections</h3>
          <ul class="list">{names.filter((name) => collections[name].kind === 'collection').map(row)}</ul>
          <h3>Pages and settings</h3>
          <ul class="list">{names.filter((name) => collections[name].kind === 'singleton').map(row)}</ul>
        </div>
      </aside>
    );
  }

  const back = (to: EntryRef, label: string) => (
    <button type="button" class="quiet" onClick={() => openEntry(to)} aria-label={`Back to ${label}`}>
      ←
    </button>
  );

  // One collection's entries.
  if (collection.kind === 'collection' && ref.id === undefined) {
    return (
      <aside class="panel" aria-label={collection.label}>
        <header>
          {back(MENU, 'Content')}
          <h2>{collection.label}</h2>
          {close}
        </header>
        <div class="body">
          <Entries key={ref.collection} name={ref.collection} collection={collection} state={state} isChanged={isChanged} />
        </div>
      </aside>
    );
  }

  // One entry's form.
  const value = entryValue(state, ref);
  const title = entryTitle(state, ref);
  return (
    <aside class="panel" aria-label={title}>
      <header>
        {back(collection.kind === 'collection' ? { collection: ref.collection } : MENU, collection.label)}
        <h2>
          {collection.kind === 'collection' && <small>{collection.singular}</small>}
          {title}
        </h2>
        {close}
      </header>
      <div class="body">
        {value ? (
          <FieldsForm
            entry={ref}
            fields={collection.fields}
            value={value}
            path={[]}
            issues={entryIssues(state, ref)}
            onChange={(path, next) => setValue(ref, path, next)}
          />
        ) : (
          <p>This entry is no longer there.</p>
        )}
        {value && collection.kind === 'collection' && <Delete entry={ref} collection={collection} state={state} />}
      </div>
    </aside>
  );
}

/** A collection's entries, a way to add one, and their order where the order means something. */
function Entries(props: { name: string; collection: Collection; state: State; isChanged: (ref: EntryRef) => boolean }) {
  const { name, collection, state } = props;
  const [adding, setAdding] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const records = (state.data[name] as { id: string }[]) ?? [];
  const what = collection.singular.toLowerCase();
  const drop = (index: number) => {
    if (dragged) moveEntry({ collection: name, id: dragged }, index);
    setDragged(null);
    setOver(null);
  };

  return (
    <>
      {adding ? (
        <NewEntry name={name} collection={collection} state={state} onDone={() => setAdding(false)} />
      ) : (
        <p class="actions">
          <button type="button" onClick={() => setAdding(true)}>
            New {what}
          </button>
        </p>
      )}
      {collection.ordered && records.length > 1 && <p class="hint">Shown on the site in this order. Drag to move, or use the arrows.</p>}
      <ul class="list">
        {records.map((record, index) => {
          const entry = { collection: name, id: record.id };
          const title = entryTitle(state, entry);
          return (
            <li
              key={record.id}
              class={`${collection.ordered ? 'ordered' : ''}${over === index && dragged && dragged !== record.id ? ' over' : ''}`}
              draggable={collection.ordered}
              onDragStart={(event) => {
                setDragged(record.id);
                event.dataTransfer?.setData('text/plain', record.id);
              }}
              onDragOver={(event) => dragged && (event.preventDefault(), setOver(index))}
              onDragEnd={() => (setDragged(null), setOver(null))}
              onDrop={(event) => (event.preventDefault(), drop(index))}
            >
              <button type="button" onClick={() => openEntry(entry)}>
                {title}
                {props.isChanged(entry) && <span class="changed">{state.original[name] && (state.original[name] as { id: string }[]).some((r) => r.id === record.id) ? 'Changed' : 'New'}</span>}
              </button>
              {collection.ordered && (
                <>
                  <button type="button" class="quiet" disabled={index === 0} onClick={() => moveEntry(entry, index - 1)} aria-label={`Move ${title} up`}>
                    ↑
                  </button>
                  <button type="button" class="quiet" disabled={index === records.length - 1} onClick={() => moveEntry(entry, index + 1)} aria-label={`Move ${title} down`}>
                    ↓
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Asks for the two things a new record can't do without: what it is called, and its id. */
function NewEntry(props: { name: string; collection: Collection; state: State; onDone: () => void }) {
  const { name, collection, state } = props;
  const [title, setTitle] = useState('');
  // The id follows the title until it is typed in itself.
  const [typedId, setTypedId] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const id = typedId ?? slugify(title);
  const problem = idProblem(state, name, id);
  const what = collection.singular.toLowerCase();
  const titleLabel = collection.fields[collection.title].label ?? 'Title';

  return (
    <form
      class="group new"
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (!title.trim() || problem) return;
        addEntry(name, id, title.trim());
        props.onDone();
      }}
    >
      <label class={`field${tried && !title.trim() ? ' invalid' : ''}`}>
        <span class="label">{titleLabel}</span>
        <input type="text" value={title} onInput={(event) => setTitle(event.currentTarget.value)} ref={first} />
        {tried && !title.trim() && <span class="problem">This is needed</span>}
      </label>
      <label class={`field${(tried || typedId !== null) && problem ? ' invalid' : ''}`}>
        <span class="label">Id</span>
        <input type="text" value={id} spellcheck={false} autocapitalize="off" onInput={(event) => setTypedId(event.currentTarget.value)} />
        <span class="hint">{collection.idHint ? `${collection.idHint} ` : ''}It can't be changed afterwards.</span>
        {(tried || typedId !== null || title) && problem && id && <span class="problem">{problem}</span>}
      </label>
      <p class="actions">
        <button type="submit" class="primary">
          Add {what}
        </button>
        <button type="button" onClick={props.onDone}>
          Cancel
        </button>
      </p>
    </form>
  );
}

/** Deleting an entry, or why it can't be deleted yet. */
function Delete({ entry, collection, state }: { entry: EntryRef; collection: Collection; state: State }) {
  const users = usedBy(state, entry);
  const what = collection.singular.toLowerCase();
  if (users.length) {
    return (
      <div class="delete">
        <p class="hint">This {what} can't be deleted while it is used by:</p>
        <ul class="users">
          {users.map((user) => (
            <li key={`${user.collection}/${user.id}`}>
              <button type="button" class="link" onClick={() => openEntry(user)}>
                {collections[user.collection].kind === 'collection' ? `${(collections[user.collection] as Collection).singular}: ` : ''}
                {entryTitle(state, user)}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div class="delete">
      <button
        type="button"
        class="danger"
        onClick={() => confirm(`Delete the ${what} "${entryTitle(state, entry)}"? It is removed from the site when you publish.`) && deleteEntry(entry)}
      >
        Delete {what}
      </button>
    </div>
  );
}

function Notice({ state }: { state: State }) {
  const [hidden, setHidden] = useState<unknown>(null);
  const notice = state.notice && state.notice !== hidden ? state.notice : null;
  // The row keeps its words while the page moves back over it.
  const last = useRef(notice);
  if (notice) last.current = notice;
  useEffect(() => {
    document.documentElement.classList.toggle(NOTICE_OPEN, notice !== null);
    document.querySelector('cms-editor')?.classList.toggle('noticed', notice !== null);
  }, [notice]);
  const shown = last.current;
  return (
    <div class={`notice ${shown?.kind ?? ''}`} role={shown?.kind === 'error' ? 'alert' : 'status'}>
      {notice && <p title={notice.text}>{notice.text}</p>}
      {!notice && shown && <p aria-hidden="true">{shown.text}</p>}
      <button type="button" class="quiet" onClick={() => setHidden(state.notice)} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}

function App({ login }: { login: string }) {
  const state = useStore();
  // The page's own text follows the working copy.
  useEffect(() => {
    if (state.status === 'ready') syncPage();
  }, [state.status, state.data, state.uploads]);
  useEffect(() => {
    document.documentElement.classList.toggle(PANEL_OPEN, state.open !== null);
    document.querySelector('cms-editor')?.classList.toggle('beside', state.open !== null);
  }, [state.open]);
  // The panel keeps what it showed while the page moves back over it.
  const [shown, setShown] = useState(state.open);
  useEffect(() => {
    if (state.open) return setShown(state.open);
    const timer = setTimeout(() => setShown(null), MOVE_MS);
    return () => clearTimeout(timer);
  }, [state.open]);
  return (
    <>
      <style>{STYLES}</style>
      <Bar login={login} state={state} />
      {state.status === 'ready' && <Hover />}
      <div class="tray">
        <Panel state={{ ...state, open: state.open ?? shown }} />
      </div>
      <div class="sheet" />
      <Notice state={state} />
    </>
  );
}

/** Remembered for the tab, so the bar only slides into view once and not on every page. */
const SEEN = 'another-github-cms:bar';

/** Signing out: the page moves back over the editor first, then the browser goes. */
function leave(event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  event.preventDefault();
  const { href } = event.currentTarget as HTMLAnchorElement;
  sessionStorage.removeItem(SEEN);
  document.documentElement.classList.remove(BAR_OPEN, PANEL_OPEN, NOTICE_OPEN);
  document.querySelector('cms-editor')?.classList.remove('shown', 'beside', 'noticed');
  setTimeout(() => location.assign(href), MOVE_MS);
}

export function start(login: string) {
  if (document.querySelector('cms-editor')) return;

  const pageStyles = document.createElement('style');
  pageStyles.textContent = PAGE_STYLES;
  document.head.append(pageStyles);

  const host = document.createElement('cms-editor');
  // Keys typed in the editor stay in the editor: the site's own shortcuts must not fire.
  for (const type of ['keydown', 'keyup', 'keypress']) host.addEventListener(type, (event) => event.stopPropagation());
  document.body.append(host);
  const page = document.documentElement;
  const show = () => {
    page.classList.add(BAR_OPEN);
    host.classList.add('shown');
  };
  if (sessionStorage.getItem(SEEN)) {
    // Already editing in this tab: everything is in place at once, also a panel left open.
    page.classList.add(INSTANT);
    host.classList.add('instant');
    show();
    setTimeout(() => {
      page.classList.remove(INSTANT);
      host.classList.remove('instant');
    }, 400);
  } else {
    sessionStorage.setItem(SEEN, '1');
    // Two frames, so the browser has drawn the page without the bar before it starts to move.
    requestAnimationFrame(() => requestAnimationFrame(show));
  }
  render(<App login={login} />, host.attachShadow({ mode: 'open' }));

  void load();
}
