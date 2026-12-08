/** Cookie names, shared by the routes and the script on every page. */

/** The session: the editor's GitHub token and login, encrypted. Not readable by scripts. */
export const SESSION_COOKIE = 'cms_session';
/** The editor's login, readable by the page script. It only decides whether the editor loads. */
export const EDITOR_COOKIE = 'cms_editor';
/** Sign-in in progress: the random state sent to GitHub and where to return to. */
export const STATE_COOKIE = 'cms_state';

/** The login shown when editing the files on this computer, in `astro dev`. */
export const LOCAL_LOGIN = 'local';
