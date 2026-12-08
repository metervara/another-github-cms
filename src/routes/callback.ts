/**
 * Finishes signing in. GitHub sends the editor back here with a code, which is traded for a token.
 * The session only starts when that token may push to the repo.
 */
import type { APIRoute } from 'astro';
import config from 'virtual:another-github-cms/config';
import { STATE_COOKIE } from '../cookies.js';
import { settings } from '../server/env.js';
import { canPush, exchangeCode, getLogin } from '../server/github.js';
import { message, redirect } from '../server/respond.js';
import { cookieOptions, startSession, unseal } from '../server/session.js';

export const prerender = false;

export const GET: APIRoute = async ({ url, cookies }) => {
  const env = settings();
  if (env.mode !== 'github') return redirect(`${config.basePath}/login`);

  const retry = { href: `${config.basePath}/login`, label: 'Try again' };
  const failed = (status: number, text: string) => message(status, 'Signing in did not work', text, retry);

  const sealed = cookies.get(STATE_COOKIE)?.value;
  const started = sealed ? await unseal<{ state: string; to: string }>(sealed, env.sessionSecret) : undefined;
  cookies.delete(STATE_COOKIE, { ...cookieOptions(url), path: config.basePath });

  const code = url.searchParams.get('code');
  if (url.searchParams.get('error')) return failed(403, 'GitHub did not grant access.');
  if (!started || !code || url.searchParams.get('state') !== started.state) {
    return failed(400, 'The sign-in took too long or was started somewhere else.');
  }

  const token = await exchangeCode({
    clientId: env.clientId,
    clientSecret: env.clientSecret,
    code,
    redirectUri: `${url.origin}${config.basePath}/callback`,
  });
  const login = token && (await getLogin(token));
  if (!token || !login) return failed(502, 'GitHub did not answer as expected.');

  const push = await canPush(token, config.repo);
  if (push === 'not-found') {
    return failed(
      403,
      `@${login} can't see ${config.repo}, or the editor's GitHub App is not installed on it.`,
    );
  }
  if (!push) return failed(403, `@${login} may not change ${config.repo}. Ask for the Write role on the repository.`);

  await startSession(cookies, url, { login, token }, env.sessionSecret);
  return redirect(started.to);
};
