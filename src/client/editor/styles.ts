/**
 * The editor's stylesheet. It lives in the editor's shadow root, so it neither affects the site
 * nor is affected by it. A site can match the editor to its own look with CSS variables on :root:
 * --cms-font, --cms-ink, --cms-paper, --cms-accent.
 */
export const BAR_HEIGHT = '2.75rem';

export const STYLES = `
  :host {
    --ink: var(--cms-ink, #1a1a1a);
    --paper: var(--cms-paper, #fff);
    --accent: var(--cms-accent, #1f5fd1);
    --muted: color-mix(in srgb, var(--ink) 60%, var(--paper));
    --line: color-mix(in srgb, var(--ink) 18%, var(--paper));
    --wash: color-mix(in srgb, var(--ink) 5%, var(--paper));
    --danger: #b3261e;
    position: fixed;
    inset: 0;
    z-index: 2147483000;
    pointer-events: none;
    font: 400 0.875rem/1.4 var(--cms-font, system-ui, sans-serif);
    color: var(--ink);
  }
  *, *::before, *::after { box-sizing: border-box; }
  .bar, .panel, .edit, .notice { pointer-events: auto; }

  button, input, select, textarea { font: inherit; color: inherit; }
  button { cursor: pointer; border: 1px solid var(--line); background: var(--paper); padding: 0.35rem 0.7rem; border-radius: 4px; }
  button:hover:not(:disabled) { background: var(--wash); }
  button:disabled { cursor: default; opacity: 0.45; }
  button.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 85%, #000); }
  button.quiet { border-color: transparent; background: none; padding: 0.2rem 0.4rem; }
  button.quiet:hover:not(:disabled) { background: var(--wash); }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

  .bar {
    position: absolute; inset: 0 0 auto 0; height: ${BAR_HEIGHT};
    display: flex; align-items: center; gap: 0.5rem; padding: 0 0.75rem;
    background: var(--ink); color: var(--paper);
    /* Above the outline of an entry that has scrolled up under the bar. */
    z-index: 2;
  }
  .bar .who { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0.8; }
  .bar .count { margin-right: auto; white-space: nowrap; }
  .bar .count::before { content: '·'; margin-right: 0.5rem; opacity: 0.6; }
  .bar button { background: none; color: inherit; border-color: color-mix(in srgb, var(--paper) 35%, transparent); }
  .bar button:hover:not(:disabled) { background: color-mix(in srgb, var(--paper) 15%, transparent); }
  .bar button.primary { background: var(--paper); color: var(--ink); border-color: var(--paper); }
  .bar button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--paper) 85%, var(--ink)); }
  .bar a { color: inherit; white-space: nowrap; margin-left: 0.5rem; }

  .notice {
    position: absolute; left: 1rem; bottom: 1rem;
    max-width: min(34rem, calc(100vw - 2rem)); padding: 0.6rem 0.6rem 0.6rem 0.9rem;
    display: flex; gap: 0.75rem; align-items: start;
    background: var(--paper); border: 1px solid var(--line); border-left: 4px solid var(--accent);
    border-radius: 4px; box-shadow: 0 6px 24px rgb(0 0 0 / 0.18);
  }
  .notice.error { border-left-color: var(--danger); }
  .notice p { margin: 0.15rem 0 0; }

  .outline { position: absolute; border: 2px solid var(--accent); border-radius: 2px; }
  .edit {
    position: absolute; translate: -100% 0; white-space: nowrap;
    background: var(--accent); border-color: var(--accent); color: #fff; border-radius: 0 0 0 4px;
    padding: 0.2rem 0.6rem; font-size: 0.8125rem;
  }
  .edit:hover:not(:disabled) { background: color-mix(in srgb, var(--accent) 85%, #000); }

  .panel {
    position: absolute; inset: ${BAR_HEIGHT} 0 0 auto; width: min(27rem, 100vw);
    display: flex; flex-direction: column; z-index: 1;
    background: var(--paper); border-left: 1px solid var(--line); box-shadow: -8px 0 32px rgb(0 0 0 / 0.14);
  }
  .panel header { display: flex; align-items: center; gap: 0.5rem; padding: 0.75rem 1rem; border-bottom: 1px solid var(--line); }
  .panel header h2 { margin: 0 auto 0 0; font-size: 1rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .panel header small { display: block; font-weight: 400; color: var(--muted); font-size: 0.75rem; }
  .panel .body { flex: 1; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 1rem; }

  .list { list-style: none; margin: 0; padding: 0; }
  .list li + li { border-top: 1px solid var(--line); }
  .list button { display: flex; width: 100%; gap: 0.5rem; text-align: left; border: 0; border-radius: 0; padding: 0.55rem 0.25rem; }
  .list .changed { margin-left: auto; color: var(--accent); font-size: 0.75rem; white-space: nowrap; }
  .list h3 { margin: 1.25rem 0 0.25rem; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 600; }
  .list h3:first-child { margin-top: 0; }

  .list li.ordered { display: flex; align-items: center; cursor: grab; }
  .list li.ordered > button:first-child { flex: 1; min-width: 0; }
  .list li.ordered > .quiet { width: auto; padding: 0.2rem 0.4rem; border-radius: 4px; }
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
    width: 100%; padding: 0.4rem 0.5rem; background: var(--paper); border: 1px solid var(--line); border-radius: 4px;
  }
  .field textarea { min-height: 6rem; resize: vertical; }
  .field.invalid input, .field.invalid select, .field.invalid textarea { border-color: var(--danger); }
  .check { display: flex; gap: 0.5rem; align-items: baseline; }
  .checks { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.25rem 0.75rem; }
  .readonly { padding: 0.4rem 0.5rem; background: var(--wash); border-radius: 4px; word-break: break-all; }

  .image { display: flex; gap: 0.75rem; align-items: start; }
  .image img, .image .empty { width: 6rem; height: 6rem; flex: none; border-radius: 4px; background: var(--wash); }
  .image img { object-fit: contain; }
  .image .empty { display: grid; place-items: center; color: var(--muted); font-size: 0.8125rem; }
  .image .about { display: grid; gap: 0.4rem; min-width: 0; }
  .image .name { word-break: break-all; color: var(--muted); font-size: 0.8125rem; }
  .image .buttons { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  .image .button { cursor: pointer; border: 1px solid var(--line); background: var(--paper); padding: 0.35rem 0.7rem; border-radius: 4px; }
  .image .button:hover { background: var(--wash); }
  .image .button.disabled { cursor: default; opacity: 0.45; }
  .image .button:focus-within { outline: 2px solid var(--accent); outline-offset: 1px; }
  .image .button input { position: absolute; width: 1px; height: 1px; opacity: 0; }

  .group { min-width: 0; border: 1px solid var(--line); border-radius: 4px; padding: 0.75rem 0.75rem 0; margin-top: 0.25rem; }
  .group > .field:last-child { margin-bottom: 0.75rem; }
  .items { list-style: none; margin: 0.25rem 0 0.5rem; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.4rem; }
  .item { border: 1px solid var(--line); border-radius: 4px; min-width: 0; }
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
  html { scroll-padding-top: ${BAR_HEIGHT}; }
  body { padding-top: ${BAR_HEIGHT}; }
  [data-cms-field][contenteditable] { outline: 1px dashed transparent; outline-offset: 3px; cursor: text; }
  [data-cms-field][contenteditable]:hover { outline-color: color-mix(in srgb, currentColor 40%, transparent); }
  [data-cms-field][contenteditable]:focus { outline: 2px solid var(--cms-accent, #1f5fd1); }
`;
