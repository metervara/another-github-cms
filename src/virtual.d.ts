/** The site's CMS configuration, provided by the integration (src/integration.ts). */
declare module 'virtual:another-github-cms/config' {
  const config: import('./config.js').CmsConfig;
  export default config;
}

/**
 * The site's own check of its content (`validate` in the configuration), or one that finds nothing.
 * It gets the parsed content of each file, by the file's path, and returns what is wrong.
 */
declare module 'virtual:another-github-cms/validate' {
  const validate: (files: Record<string, unknown>) => import('./content.js').Issue[];
  export default validate;
}
