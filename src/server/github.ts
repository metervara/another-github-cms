/** The calls to GitHub that signing in needs. */

const API = 'https://api.github.com';

const headers = (token: string) => ({
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${token}`,
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'another-github-cms',
});

/** Where the editor is sent to sign in. GitHub sends them back to `redirectUri` with a code. */
export function authorizeUrl(options: { clientId: string; redirectUri: string; state: string }) {
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', options.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('state', options.state);
  return url.href;
}

/** Trades the code GitHub sent back for a user access token. */
export async function exchangeCode(options: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
}): Promise<string | undefined> {
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      code: options.code,
      redirect_uri: options.redirectUri,
    }),
  });
  if (!response.ok) return undefined;
  const result = (await response.json()) as { access_token?: string };
  return result.access_token;
}

/** The username the token belongs to. */
export async function getLogin(token: string): Promise<string | undefined> {
  const response = await fetch(`${API}/user`, { headers: headers(token) });
  if (!response.ok) return undefined;
  return ((await response.json()) as { login?: string }).login;
}

/**
 * Whether the token may push to the repo. A GitHub App's user token can only do what both the app
 * and the user may do, so this is false when the user has no write access, and "not-found" when
 * the app isn't installed on the repo or the user can't see it.
 */
export async function canPush(token: string, repo: string): Promise<boolean | 'not-found'> {
  const response = await fetch(`${API}/repos/${repo}`, { headers: headers(token) });
  if (response.status === 404) return 'not-found';
  if (!response.ok) return false;
  return Boolean(((await response.json()) as { permissions?: { push?: boolean } }).permissions?.push);
}
