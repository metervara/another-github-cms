/**
 * The session cookie. It holds the editor's GitHub token, so it is encrypted (AES-GCM, with a key
 * made from CMS_SESSION_SECRET) and marked HttpOnly: scripts on the page never see the token, and
 * every call to GitHub goes through the routes.
 */
import type { AstroCookies } from 'astro';
import { EDITOR_COOKIE, SESSION_COOKIE } from '../cookies.js';

export type Session = {
  /** GitHub username, or "local" when editing the files on this computer. */
  login: string;
  /** GitHub user access token. Empty for a local session. */
  token: string;
};

const MAX_AGE = 60 * 60 * 24 * 30;

const encoder = new TextEncoder();
const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));

async function keyFrom(secret: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Encrypts a value into text that is safe in a cookie. */
export async function seal(value: unknown, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = encoder.encode(JSON.stringify(value));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(secret), data));
  return `${toBase64Url(iv)}.${toBase64Url(encrypted)}`;
}

/** The value `seal` was given, or undefined when the text was changed or made with another secret. */
export async function unseal<T>(sealed: string, secret: string): Promise<T | undefined> {
  try {
    const [iv, encrypted] = sealed.split('.').map(fromBase64Url);
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await keyFrom(secret), encrypted);
    return JSON.parse(new TextDecoder().decode(data)) as T;
  } catch {
    return undefined;
  }
}

/** Cookie options shared by everything the routes set. `Secure` is left off on http://localhost. */
export const cookieOptions = (url: URL) => ({ path: '/', sameSite: 'lax' as const, secure: url.protocol === 'https:' });

export async function startSession(cookies: AstroCookies, url: URL, session: Session, secret: string) {
  const options = { ...cookieOptions(url), maxAge: MAX_AGE };
  cookies.set(SESSION_COOKIE, await seal(session, secret), { ...options, httpOnly: true });
  cookies.set(EDITOR_COOKIE, session.login, options);
}

export function endSession(cookies: AstroCookies, url: URL) {
  cookies.delete(SESSION_COOKIE, cookieOptions(url));
  cookies.delete(EDITOR_COOKIE, cookieOptions(url));
}

/** The signed-in editor, if any. */
export async function getSession(cookies: AstroCookies, secret: string): Promise<Session | undefined> {
  const sealed = cookies.get(SESSION_COOKIE)?.value;
  return sealed ? unseal<Session>(sealed, secret) : undefined;
}
