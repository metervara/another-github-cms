/**
 * The Astro integration (this file is compiled to JavaScript; the paths below are those of the
 * compiled files): adds the editor's routes under the configured base path, a tiny script on
 * every page that loads the editor for signed-in editors, and the site's CMS configuration as a
 * module the routes and the editor can import.
 */
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import type { CmsConfig } from './config.js';

const PACKAGE = 'another-github-cms';
const CONFIG_MODULE = 'virtual:another-github-cms/config';
const VALIDATE_MODULE = 'virtual:another-github-cms/validate';
const ROUTES = ['login', 'callback', 'logout', 'content', 'upload', 'media'] as const;

type VitePlugin = NonNullable<NonNullable<Parameters<typeof import('astro/config').defineConfig>[0]['vite']>['plugins']>[number];

/**
 * Gives the script on every page the address of the editor's code, as `__CMS_EDITOR_URL__`.
 *
 * The editor is built as a file of its own and loaded from that address, rather than with an
 * import() that Vite can see. Vite wraps those in a preload helper, which every visitor would
 * download as one more file.
 */
function editorUrl(): VitePlugin {
  const entry = fileURLToPath(new URL('./client/editor/index.js', import.meta.url));
  const boot = fileURLToPath(new URL('./client/boot.js', import.meta.url));
  let building = false;
  let reference: string | undefined;
  return {
    name: 'another-github-cms:editor-url',
    configResolved(config) {
      building = config.command === 'build';
    },
    buildStart() {
      reference = undefined;
      if (building && this.environment.name === 'client') reference = this.emitFile({ type: 'chunk', id: entry });
    },
    transform(code, id) {
      if (id.split('?')[0] !== boot) return;
      const url = reference ? `import.meta.ROLLUP_FILE_URL_${reference}` : JSON.stringify(`/@fs${entry}`);
      return code.replaceAll('__CMS_EDITOR_URL__', url);
    },
  };
}

export function cms(config: CmsConfig): AstroIntegration {
  return {
    name: 'another-github-cms',
    hooks: {
      'astro:config:setup': ({ config: astro, injectRoute, injectScript, updateConfig }) => {
        const modules: Record<string, string> = {
          [CONFIG_MODULE]: `export default ${JSON.stringify(config)};`,
          [VALIDATE_MODULE]: config.validate
            ? `export { default } from ${JSON.stringify(fileURLToPath(new URL(config.validate, astro.root)))};`
            : 'export default () => [];',
        };

        for (const route of ROUTES) {
          injectRoute({
            pattern: `${config.basePath}/${route}`,
            entrypoint: new URL(`./routes/${route}.js`, import.meta.url),
            prerender: false,
          });
        }

        injectScript('page', `import 'another-github-cms/boot';`);

        updateConfig({
          vite: {
            // The package's files import the modules below and Astro's own, so Vite has to build
            // them rather than hand them to Node or bundle them ahead of time as they are.
            ssr: { noExternal: [PACKAGE] },
            optimizeDeps: {
              exclude: [PACKAGE],
              include: [`${PACKAGE} > preact`, `${PACKAGE} > preact/hooks`, `${PACKAGE} > preact/jsx-runtime`],
            },
            plugins: [
              editorUrl(),
              {
                name: 'another-github-cms:modules',
                resolveId: (id) => (id in modules ? `\0${id}` : undefined),
                load: (id) => (id.startsWith('\0') ? modules[id.slice(1)] : undefined),
              },
            ],
          },
        });
      },
    },
  };
}
