/**
 * On every page. Visitors pay for one look at the cookies. The editor itself is only downloaded
 * when the cookie that signing in sets is there.
 */
// The same name as EDITOR_COOKIE in ../cookies. Written out here because this script must not
// share a file with the editor: visitors would download that file too.
const EDITOR_COOKIE = 'cms_editor';

const login = document.cookie
  .split('; ')
  .find((cookie) => cookie.startsWith(`${EDITOR_COOKIE}=`))
  ?.slice(EDITOR_COOKIE.length + 1);

/** The address of the editor's code (client/editor/index.tsx), filled in by the integration. */
declare const __CMS_EDITOR_URL__: string;

if (login) {
  void import(/* @vite-ignore */ __CMS_EDITOR_URL__).then((editor: typeof import('./editor/index.js')) =>
    editor.start(decodeURIComponent(login)),
  );
}

export {};
