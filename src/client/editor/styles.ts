/**
 * The editor's stylesheet. It lives in the editor's shadow root, so it neither affects the site
 * nor is affected by it. A site can match the editor to its own look with CSS variables on :root:
 * --cms-font, --cms-ink, --cms-paper, --cms-accent.
 */
export const BAR_HEIGHT = '2.75rem';
export const PANEL_WIDTH = '27rem';
/** Set on <html> while the bar is there and while the panel is open, so the page makes room. */
export const BAR_OPEN = 'cms-bar-open';
export const PANEL_OPEN = 'cms-panel-open';
/** Set on <html> for a moment at page load, so the room is there at once instead of sliding. */
export const INSTANT = 'cms-instant';
/** The row under the bar that a message is shown in, and the class on <html> while one is. */
export const NOTICE_HEIGHT = '2.25rem';
export const NOTICE_OPEN = 'cms-notice-open';
/** How long the page takes to move out of the way, in milliseconds. */
export const MOVE_MS = 280;
const MOVE = `${MOVE_MS}ms cubic-bezier(0.2, 0, 0, 1)`;

export const STYLES = `
  :host {
    --ink: var(--cms-ink, #00f);
    --paper: var(--cms-paper, #fff);
    --accent: var(--cms-accent, #00f);
    /* Quieter text is smaller or lighter in weight, not paler: one blue throughout. */
    --muted: var(--ink);
    --line: color-mix(in srgb, var(--ink) 30%, var(--paper));
    --wash: color-mix(in srgb, var(--ink) 5%, var(--paper));
    /* The page lies on top of the editor and casts this onto it. */
    --shade: color-mix(in srgb, color-mix(in srgb, var(--accent) 60%, #000) 50%, transparent);
    --danger: #b3261e;
    position: fixed;
    inset: 0;
    z-index: 2147483000;
    pointer-events: none;
    font: 400 0.875rem/1.4 var(--cms-font, system-ui, sans-serif);
    color: var(--ink);
  }
  *, *::before, *::after { box-sizing: border-box; }
  .bar, .tray, .edit, .notice { pointer-events: auto; }
  .bar, .panel, .notice { background: var(--paper); }

  button, input, select, textarea { font: inherit; color: inherit; border-radius: 0; }
  button { cursor: pointer; border: 1px solid var(--ink); background: var(--paper); padding: 0.35rem 0.7rem; }
  button:hover:not(:disabled) { background: var(--wash); }
  button:disabled { cursor: default; opacity: 0.45; }
  button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 85%, #000); }
  button.quiet { border-color: transparent; background: none; padding: 0.2rem 0.4rem; }
  button.quiet:hover:not(:disabled) { background: var(--wash); }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  /* Bar and panel do not move. They lie still behind the page, and the page uncovers them as it
     moves out of the way: each is clipped to the part the page has left so far. The host carries
     .shown while the bar is there and .beside while the panel is open. */
  .bar {
    position: absolute; inset: 0 0 auto 0; height: ${BAR_HEIGHT};
    display: flex; align-items: center; gap: 0.5rem; padding: 0 0.75rem;
    color: var(--ink);
    /* Above the outline of an entry that has scrolled up under the bar. */
    z-index: 2;
    clip-path: inset(0 0 100% 0); visibility: hidden;
    transition: clip-path ${MOVE}, visibility 0s ${MOVE_MS}ms;
  }
  :host(.shown) .bar { clip-path: inset(0); visibility: visible; transition: clip-path ${MOVE}; }

  /* The page, as far as the editor is concerned: an empty frame exactly over it, whose shadow
     falls on the bar and the panel around it. One shadow, so it has no seams. */
  .sheet {
    position: absolute; inset: 0; z-index: 3; pointer-events: none;
    box-shadow: 0 0 0.7rem var(--shade);
    transition: top ${MOVE}, right ${MOVE};
  }
  :host(.shown) .sheet { top: ${BAR_HEIGHT}; }
  :host(.shown.noticed) .sheet { top: calc(${BAR_HEIGHT} + ${NOTICE_HEIGHT}); }
  @media (min-width: 55.01rem) { :host(.beside) .sheet { right: ${PANEL_WIDTH}; } }
  :host(.instant) .bar, :host(.instant) .sheet, :host(.instant) .tray, :host(.instant) .notice { transition: none; }
  @media (prefers-reduced-motion: reduce) { .bar, .sheet, .tray, .notice { transition: none !important; } }
  .bar .who { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bar .count { margin-right: auto; white-space: nowrap; }
  .bar .count::before { content: '·'; margin-right: 0.5rem; opacity: 0.6; }
  .bar a { color: inherit; white-space: nowrap; margin-left: 0.5rem; }

  /* A message lies in a row of its own under the bar, and the page moves down a little further
     to show it. Beside the panel, not over it. */
  .notice {
    position: absolute; inset: ${BAR_HEIGHT} 0 auto 0; height: ${NOTICE_HEIGHT}; z-index: 2;
    display: flex; align-items: center; gap: 0.5rem; padding: 0 0.4rem 0 0.75rem;
    border-top: 1px solid var(--line);
    clip-path: inset(0 0 100% 0); visibility: hidden;
    transition: clip-path ${MOVE}, right ${MOVE}, visibility 0s ${MOVE_MS}ms;
  }
  :host(.noticed) .notice { clip-path: inset(0); visibility: visible; transition: clip-path ${MOVE}, right ${MOVE}; }
  @media (min-width: 55.01rem) { :host(.beside) .notice { right: ${PANEL_WIDTH}; } }
  .notice.error { color: var(--danger); }
  .notice p { margin: 0 auto 0 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .outline { position: absolute; border: 2px solid var(--accent); }
  .edit {
    position: absolute; translate: -100% 0; white-space: nowrap;
    background: var(--accent); border-color: var(--accent); color: #fff;
    padding: 0.2rem 0.6rem; font-size: 0.8125rem;
  }
  .edit:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 85%, #000); }

  .tray {
    position: absolute; inset: ${BAR_HEIGHT} 0 0 auto; width: min(${PANEL_WIDTH}, 100vw); z-index: 1;
    clip-path: inset(0 0 0 100%); visibility: hidden;
    transition: clip-path ${MOVE}, visibility 0s ${MOVE_MS}ms;
  }
  :host(.beside) .tray { clip-path: inset(0); visibility: visible; transition: clip-path ${MOVE}; }
  .panel { height: 100%; display: flex; flex-direction: column; }
  /* Too narrow for the page to move aside: the panel lies over it instead, above its shadow. */
  @media (max-width: 55rem) {
    .tray { z-index: 4; transition: clip-path ${MOVE}, top ${MOVE}, visibility 0s ${MOVE_MS}ms; }
    :host(.noticed) .tray { top: calc(${BAR_HEIGHT} + ${NOTICE_HEIGHT}); }
    :host(.beside) .tray { clip-path: inset(0 0 0 -3rem); }
    .panel { box-shadow: -8px 0 32px var(--shade); }
  }
  .panel header { display: flex; align-items: center; gap: 0.5rem; padding: 0.75rem 1rem; border-bottom: 1px solid var(--line); }
  .panel header h2 { margin: 0 auto 0 0; font-size: 1rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .panel header small { display: block; font-weight: 400; color: var(--muted); font-size: 0.75rem; }
  .panel .body { flex: 1; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 1rem; }

  .list { list-style: none; margin: 0; padding: 0; }
  .list li + li { border-top: 1px solid var(--line); }
  .list button { display: flex; width: 100%; gap: 0.5rem; text-align: left; border: 0; padding: 0.55rem 0.25rem; }
  .list .changed { margin-left: auto; color: var(--accent); font-size: 0.75rem; white-space: nowrap; }
  .list h3 { margin: 1.25rem 0 0.25rem; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 600; }
  .list h3:first-child { margin-top: 0; }

  .list li.ordered { display: flex; align-items: center; cursor: grab; }
  .list li.ordered > button:first-child { flex: 1; min-width: 0; }
  .list li.ordered > .quiet { width: auto; padding: 0.2rem 0.4rem; }
  .list li.over { box-shadow: 0 -2px 0 var(--accent); }
  .actions { display: flex; gap: 0.4rem; margin: 0 0 0.75rem; }
  .body > .hint { color: var(--muted); font-size: 0.8125rem; margin: 0 0 0.5rem; }
  .new { margin: 0 0 1rem; }
  .new .actions { margin-bottom: 0.75rem; }
  .delete { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--line); }
  .delete .hint { color: var(--muted); margin: 0 0 0.25rem; }
  .delete .users { margin: 0; padding-left: 1.1rem; }
  button.danger { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 40%, var(--paper)); }
  button.link { border: 0; background: none; padding: 0; text-decoration: underline; text-align: left; }

  .field { display: block; margin: 0 0 1.1rem; }
  .field > .label { display: block; font-weight: 600; margin-bottom: 0.25rem; }
  .field .optional { font-weight: 400; color: var(--muted); }
  .field .hint { display: block; color: var(--muted); font-size: 0.8125rem; margin-top: 0.25rem; }
  .field .problem { display: block; color: var(--danger); font-size: 0.8125rem; margin-top: 0.25rem; }
  .field input[type='text'], .field input[type='number'], .field input[type='date'], .field select, .field textarea {
    width: 100%; padding: 0.4rem 0.5rem; background: var(--paper); border: 1px solid var(--ink);
  }
  .field textarea { min-height: 6rem; resize: vertical; }
  /* The browser's own select, checkbox and number arrows come rounded, so they are drawn here. */
  :host select {
    appearance: none; -webkit-appearance: none; padding: 0.4rem 1.7rem 0.4rem 0.5rem;
    background-color: var(--paper); border: 1px solid var(--ink);
    background-image: linear-gradient(45deg, transparent 50%, var(--ink) 50%), linear-gradient(135deg, var(--ink) 50%, transparent 50%);
    background-size: 0.3rem 0.3rem; background-repeat: no-repeat;
    background-position: calc(100% - 0.9rem) 50%, calc(100% - 0.6rem) 50%;
  }
  input[type='number'] { appearance: textfield; -moz-appearance: textfield; }
  input[type='number']::-webkit-inner-spin-button, input[type='number']::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
  input[type='checkbox'] {
    appearance: none; -webkit-appearance: none; flex: none; margin: 0; width: 0.9rem; height: 0.9rem;
    border: 1px solid var(--ink); background: var(--paper); translate: 0 0.12rem; cursor: pointer;
  }
  input[type='checkbox']:checked { background: var(--accent); box-shadow: inset 0 0 0 2px var(--paper); }
  .field.invalid input, .field.invalid select, .field.invalid textarea { border-color: var(--danger); }
  .check { display: flex; gap: 0.5rem; align-items: baseline; }
  .checks { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.25rem 0.75rem; }
  .readonly { padding: 0.4rem 0.5rem; background: var(--wash); word-break: break-all; }

  .image { display: flex; gap: 0.75rem; align-items: start; }
  .image img, .image .empty { width: 6rem; height: 6rem; flex: none; background: var(--wash); }
  .image img { object-fit: contain; }
  .image .empty { display: grid; place-items: center; color: var(--muted); font-size: 0.8125rem; }
  .image .about { display: grid; gap: 0.4rem; min-width: 0; }
  .image .name { word-break: break-all; color: var(--muted); font-size: 0.8125rem; }
  .image .buttons { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  .image .button { cursor: pointer; border: 1px solid var(--ink); background: var(--paper); padding: 0.35rem 0.7rem; }
  .image .button:hover { background: var(--wash); }
  .image .button.disabled { cursor: default; opacity: 0.45; }
  .image .button:focus-within { outline: 2px solid var(--accent); outline-offset: 1px; }
  .image .button input { position: absolute; width: 1px; height: 1px; opacity: 0; }

  .group { min-width: 0; border: 1px solid var(--line); padding: 0.75rem 0.75rem 0; margin-top: 0.25rem; }
  .group > .field:last-child { margin-bottom: 0.75rem; }
  .items { list-style: none; margin: 0.25rem 0 0.5rem; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  .item { border: 1px solid var(--line); min-width: 0; }
  .item > .row { display: flex; align-items: center; gap: 0.15rem; padding: 0.2rem 0.25rem 0.2rem 0.5rem; }
  .item > .row .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; border: 0; background: none; padding: 0.2rem 0; }
  .item > .row .plain { flex: 1; min-width: 0; }
  .item > .content { border-top: 1px solid var(--line); padding: 0.75rem 0.75rem 0; }
  .item.invalid { border-color: var(--danger); }
  .add { display: flex; gap: 0.4rem; }
  .add select { flex: 1; min-width: 0; }
`;

/** Added to the page itself: room for the bar, and a hint of what can be typed into. */
export const PAGE_STYLES = `
  /* The page moves out of the way, down for the bar and aside for the panel, instead of being
     covered. Aside only where there is room for both. */
  html { transition: padding-right ${MOVE}; }
  body { transition: padding-top ${MOVE}; }
  html.${BAR_OPEN} { scroll-padding-top: ${BAR_HEIGHT}; }
  html.${BAR_OPEN} body { padding-top: ${BAR_HEIGHT}; }
  html.${BAR_OPEN}.${NOTICE_OPEN} body { padding-top: calc(${BAR_HEIGHT} + ${NOTICE_HEIGHT}); }
  @media (min-width: 55.01rem) { html.${PANEL_OPEN} { padding-right: ${PANEL_WIDTH}; } }
  html.${INSTANT}, html.${INSTANT} body { transition: none; }
  @media (prefers-reduced-motion: reduce) { html, body { transition: none; } }
  [data-cms-field][contenteditable] { outline: 1px dashed transparent; outline-offset: 3px; cursor: text; }
  [data-cms-field][contenteditable]:hover { outline-color: color-mix(in srgb, currentColor 40%, transparent); }
  [data-cms-field][contenteditable]:focus { outline: 2px solid var(--cms-accent, #00f); }
`;
