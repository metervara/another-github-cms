/**
 * Starts signing in: sends the editor to GitHub, remembering a random `state` and the page to
 * return to. `?to=/art` returns there afterwards.
 */
import type { APIRoute } from 'astro';
import config from 'virtual:another-github-cms/config';
import { LOCAL_LOGIN, STATE_COOKIE } from '../cookies.js';
import { settings } from '../server/env.js';
import { authorizeUrl } from '../server/github.js';
import { localPath, message, redirect } from '../server/respond.js';
import { cookieOptions, seal, startSession } from '../server/session.js';

export const prerender = false;

export const GET: APIRoute = async ({ url, cookies }) => {
  const env = settings();
  const to = localPath(url.searchParams.get('to'));

  if (env.mode === 'unconfigured') {
    return message(500, 'The editor is not set up', `Missing environment variables: ${env.missing.join(', ')}.`);
  }

  // `astro dev` without a GitHub App: edit the files on this computer, with nobody to sign in.
  if (env.mode === 'local') {
    await startSession(cookies, url, { login: LOCAL_LOGIN, token: '' }, env.sessionSecret);
    return redirect(to);
  }

  const state = crypto.randomUUID();
  cookies.set(STATE_COOKIE, await seal({ state, to }, env.sessionSecret), {
    ...cookieOptions(url),
    path: config.basePath,
    httpOnly: true,
    maxAge: 600,
  });
  return redirect(
    authorizeUrl({ clientId: env.clientId, redirectUri: `${url.origin}${config.basePath}/callback`, state }),
  );
};
