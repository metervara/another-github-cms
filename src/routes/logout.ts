/** Signs out: removes the session and returns to the site. `?to=/art` returns there. */
import type { APIRoute } from 'astro';
import { localPath, redirect } from '../server/respond.js';
import { endSession } from '../server/session.js';

export const prerender = false;

export const GET: APIRoute = ({ url, cookies }) => {
  endSession(cookies, url);
  return redirect(localPath(url.searchParams.get('to')));
};
