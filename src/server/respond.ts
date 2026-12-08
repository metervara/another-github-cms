/** Responses shared by the routes. None of them may be cached or indexed. */

const HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function redirect(location: string): Response {
  return new Response(null, { status: 302, headers: { ...HEADERS, Location: location } });
}

/** A plain page with a message, for when signing in can't go on. */
export function message(status: number, title: string, text: string, link?: { href: string; label: string }): Response {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>${escape(title)}</title>
    <style>
      body { margin: 0; min-height: 100dvh; display: grid; place-items: center; font: 1rem/1.5 system-ui, sans-serif; color: #1a1a1a; background: #fff; }
      main { max-width: 32rem; padding: 2rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { margin: 0 0 1rem; }
      a { color: inherit; }
    </style>
  </head>
  <body>
    <main>
      <h1>${escape(title)}</h1>
      <p>${escape(text)}</p>
      ${link ? `<p><a href="${escape(link.href)}">${escape(link.label)}</a></p>` : ''}
    </main>
  </body>
</html>`;
  return new Response(html, { status, headers: { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });
}

/**
 * A path on this site to return to after signing in or out. Anything else (another site, a
 * protocol-relative address) becomes the home page.
 */
export function localPath(value: string | null | undefined): string {
  return value && /^\/(?![/\\])/.test(value) ? value : '/';
}
