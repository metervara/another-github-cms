# another-github-cms

A small CMS for Astro sites. Content is JSON files in the site's GitHub repo, editors sign in with
GitHub, and editing happens on the site's own pages. Publishing is one commit, which the host then
builds. There is no database and no separate admin site.

It is opinionated and has no options for other setups:

- **Astro 7** with pages built ahead of time, deployed on **Netlify** with `@astrojs/netlify`.
- **GitHub** is the content store, reached through a **GitHub App**.
- Content is **JSON** in two shapes: a *collection* (one file holding a list of records, each with
  an `id`) or a *singleton* (one file holding one object).
- **Images** live in the repo next to the content and are optimised by Astro at build time.
- The editor's interface is in English.

## Install

Releases are tarballs attached to this repo's GitHub releases:

```bash
npm install https://github.com/metervara/another-github-cms/releases/download/v0.1.0/another-github-cms-0.1.0.tgz
```

## Set up

### 1. The integration

```ts
// astro.config.ts
import { defineConfig } from 'astro/config';
import netlify from '@astrojs/netlify';
import cms from 'another-github-cms';
import cmsConfig from './cms.config';

export default defineConfig({
  adapter: netlify(),
  // The editor keeps its own encrypted cookie and does not use Astro's sessions.
  session: false,
  integrations: [cms(cmsConfig)],
});
```

### 2. The configuration

```ts
// cms.config.ts
import { collection, defineCms, image, list, number, object, reference, select, singleton, text } from 'another-github-cms';

const posts = collection({
  label: 'Posts',
  singular: 'Post',
  file: 'content/posts.json',
  mediaFolder: 'content/images/posts',
  title: 'title',
  ordered: true, // the order of the file means something, so the editor offers reordering
  fields: {
    title: text({ label: 'Title' }),
    year: number({ label: 'Year', integer: true, optional: true }),
    status: select(['draft', 'published'], { label: 'Status', default: 'draft' }),
    author: reference('authors', { label: 'Author', optional: true }),
    images: list(
      object({
        src: image({ label: 'Image' }),
        alt: text({ label: 'Description' }),
      }),
      { label: 'Images', itemLabel: 'image', summary: 'alt', min: 1 },
    ),
  },
});

const authors = collection({
  label: 'Authors',
  singular: 'Author',
  file: 'content/authors.json',
  title: 'name',
  fields: { name: text({ label: 'Name' }) },
});

const about = singleton({
  label: 'About',
  file: 'content/pages/about.json',
  fields: { title: text({ label: 'Title' }), body: text({ label: 'Text', multiline: true }) },
});

export default defineCms({
  basePath: '/cms', // where the sign-in and content routes live
  repo: 'owner/name',
  branch: 'main',
  // Optional: a module whose default export checks content with the site's own schema.
  validate: './src/content/validate.ts',
  collections: { posts, authors, about },
});
```

Field types: `text`, `number`, `boolean`, `select`, `date`, `reference`, `image`, `object` and
`list`. Every field takes `label`, `hint` and `optional`. Keys in a file that have no field are kept
as they are.

Image fields store a path relative to the content file (`./images/posts/a.webp`), which is what
Astro's `image()` schema helper expects.

`validate` is `(files: Record<path, parsed JSON>) => Issue[]`. It runs in the editor before
publishing and again on the server, so the module must work in both. The editor already checks what
the field definitions imply: required fields, choices, and references and images that exist.

### 3. Markers

Tell the editor what an element shows. Visitors download the attributes and nothing reads them.

```astro
---
import { entry, field, picture } from 'another-github-cms';
---
<article {...entry('posts', post.id)}>
  <h1 {...field('title')}>{post.title}</h1>
  <Picture src={post.images[0].src} alt={post.images[0].alt} {...picture('images.0.src', post.images[0].src)} />
</article>

<section {...entry('about')}>…</section>
```

- `entry(collection, id?)` gives the element an outline and an **Edit** button on hover.
- `field(path)` makes an element whose text is exactly one field's value editable in place.
- `picture(path, src)` lets the editor show a newly chosen image in place of the built one. `src` is
  the image as Astro gives it for an `image()` field.

Anything without a marker is still reachable from **Content** in the editor's bar.

### 4. The GitHub App

1. In GitHub: *Settings → Developer settings → GitHub Apps → New GitHub App*.
   - Callback URL: `https://<your site>/cms/callback`. Add one per address the site is served from.
   - Uncheck *Expire user authorization tokens*.
   - Webhook: uncheck *Active*.
   - Repository permissions: *Contents: Read and write*. Nothing else.
2. Copy the **Client ID** (it starts with `Iv`; the numeric App ID does not work) and generate a
   client secret.
3. Install the app on the site's repo.
4. Set three environment variables on Netlify, for the Functions scope, and redeploy:

| Variable | Value |
| --- | --- |
| `CMS_GITHUB_CLIENT_ID` | the app's client ID |
| `CMS_GITHUB_CLIENT_SECRET` | the client secret |
| `CMS_SESSION_SECRET` | any long random string, e.g. from `openssl rand -base64 32` |

Only people who can push to the repo get in.

## Using it

- `/cms/login` signs in and returns to the site, where a bar at the top shows who is editing.
  `/cms/login?to=/some/page` returns to that page. `/cms/logout` signs out.
- Hover a marked entry and choose **Edit**, type into marked text on the page, or open **Content**.
- Collections have a **New** button; entries are deleted at the foot of their form, unless other
  entries refer to them; ordered collections can be rearranged.
- An image field takes a new photo. The browser scales it to at most 3000 px and saves it as WebP
  (JPEG in Safari) under a name made from the file name.
- Changes are kept in the browser until **Publish**, which saves them all, images included, as one
  commit. **Discard** throws them away.
- Nothing is published if a value is wrong, or if a content file changed in the repo after the
  editor started changing it.

**Locally,** `astro dev` without `CMS_GITHUB_CLIENT_ID` needs no sign-in: `/cms/login` starts
editing straight away, and Publish writes the files in the working tree.

**Branch deploys:** to try the editor without touching live content, set `branch` from Netlify's
build environment, so each deploy edits the branch it was built from:

```ts
const { CONTEXT, HEAD } = process.env;
const branch = CONTEXT && CONTEXT !== 'production' && HEAD ? HEAD : 'main';
```

## How it works

| Part | Does |
| --- | --- |
| `src/integration.ts` | the Astro integration: injects the routes and the page script, provides the site's configuration to both |
| `src/routes/` | `login`, `callback`, `logout`, `content` (read the files, publish), `upload` (one new image) and `media` (an image for the editor's previews) |
| `src/server/` | the secrets, the encrypted session cookie, sign-in, and reading and committing content |
| `src/client/boot.ts` | on every page: loads the editor when the editor's cookie is there |
| `src/client/editor/` | the editing layer, in Preact, in a shadow root so the site's styles and the editor's don't meet |
| `src/content.ts` | shared by server and editor: how files are written, and the checks the field definitions imply |

Visitors download one small script that looks for a cookie. The editor's code is only fetched for a
signed-in editor. The routes run as a Netlify function; every page is still built ahead of time.

A publish is one commit made with GitHub's Git Data API. New images are first stored as loose blobs,
one request each, and the commit's tree points at them. Each content file is sent with the SHA it
was edited from, and the route refuses to write over a file that has changed since.

The editor can be matched to a site with CSS variables on `:root`: `--cms-font`, `--cms-ink`,
`--cms-paper` and `--cms-accent`.

## Developing

```bash
npm install
npm run build   # compiles src/ to dist/ with tsc
```

Relative imports name the compiled file (`./config.js`), as Node needs them. `src/client/boot.ts`
must not import anything the editor also imports: a shared module becomes a file every visitor
downloads.

To release: set the version in `package.json`, commit, tag `v<version>`, run `npm pack`, and attach
the tarball to a GitHub release for the tag.
