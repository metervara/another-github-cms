/**
 * The secrets the routes need, read from environment variables when a request comes in:
 *
 *   CMS_GITHUB_CLIENT_ID      the GitHub App's client ID
 *   CMS_GITHUB_CLIENT_SECRET  a client secret generated for the app
 *   CMS_SESSION_SECRET        any long random string; encrypts the session cookie
 */
import { getSecret } from 'astro:env/server';

export type Settings =
  /** `astro dev` without a GitHub App: no sign-in, and content is the files on this computer. */
  | { mode: 'local'; sessionSecret: string }
  | { mode: 'github'; clientId: string; clientSecret: string; sessionSecret: string }
  | { mode: 'unconfigured'; missing: string[] };

export function settings(): Settings {
  const values = {
    CMS_GITHUB_CLIENT_ID: getSecret('CMS_GITHUB_CLIENT_ID'),
    CMS_GITHUB_CLIENT_SECRET: getSecret('CMS_GITHUB_CLIENT_SECRET'),
    CMS_SESSION_SECRET: getSecret('CMS_SESSION_SECRET'),
  };

  if (import.meta.env.DEV && !values.CMS_GITHUB_CLIENT_ID) {
    return { mode: 'local', sessionSecret: 'local development' };
  }

  const missing = Object.entries(values)
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) return { mode: 'unconfigured', missing };

  return {
    mode: 'github',
    clientId: values.CMS_GITHUB_CLIENT_ID!,
    clientSecret: values.CMS_GITHUB_CLIENT_SECRET!,
    sessionSecret: values.CMS_SESSION_SECRET!,
  };
}
