/** What the routes for a signed-in editor share: who is asking, and how they are answered. */
import type { AstroCookies } from 'astro';
import config from 'virtual:another-github-cms/config';
import { LOCAL_LOGIN } from '../cookies.js';
import { settings } from './env.js';
import { getSession } from './session.js';
import { githubStore, localStore, StoreError, type Store } from './store.js';

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });

export const signedOut = () => json(401, { error: 'Not signed in' });

/** The store for the signed-in editor, with their login, or nothing when nobody is signed in. */
export async function open(cookies: AstroCookies): Promise<{ store: Store; login: string } | undefined> {
  const env = settings();
  if (env.mode === 'unconfigured') return undefined;
  const session = await getSession(cookies, env.sessionSecret);
  if (!session) return undefined;
  // A session only counts in the mode it was started in.
  if (env.mode === 'local') return session.login === LOCAL_LOGIN ? { store: localStore(config), login: session.login } : undefined;
  return session.token ? { store: githubStore(config, session), login: session.login } : undefined;
}

export const failed = (error: unknown) => {
  if (error instanceof StoreError && error.status === 401) return signedOut();
  console.error(error);
  return json(502, { error: error instanceof Error ? error.message : 'Something went wrong' });
};
