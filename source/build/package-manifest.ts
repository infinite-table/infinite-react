/**
 * The entry points of the published React and Vue packages: the `exports` map
 * of their package.json. (The small files it points at come from
 * build/write-entry-points.mjs.)
 *
 * Both packages have two builds:
 * - production: index.mjs / index.js. No development-only code in it.
 * - development: index.dev.mjs / index.dev.js, with the checks behind
 *   `__DEV_CHECKS__` (globals.d.ts). Bundlers pick it by themselves through
 *   the "development" condition, which they set in development mode.
 *
 * Node doesn't set that condition, also when a dev server runs there (Vite
 * leaves the packages of a server render to Node). So Node gets
 * index.node.js, which loads the development build when NODE_ENV is
 * "development", as Vite and Next.js set it while you develop, and the
 * production build otherwise.
 *
 * build/check-package.mjs verifies all of this on the built packages.
 *
 * (Angular has one file, where `__DEV_CHECKS__` is Angular's own `ngDevMode`:
 * tsup.angular.config.ts.)
 */
const esm = (file: string) => ({ types: './index.d.mts', default: file });
const cjs = (file: string) => ({ types: './index.d.ts', default: file });
/**
 * A CSS file, with an empty declaration next to it: since TypeScript 6
 * (`noUncheckedSideEffectImports`), `import '<package>/index.css'` is error
 * TS2882 when TypeScript finds no types for it, in apps that don't declare
 * `*.css` themselves. Without the `types` key it doesn't look for the file.
 */
const css = (file: string) => ({ types: `${file}.d.ts`, default: file });

/**
 * Where one build is loaded from. An app must end up with ONE copy of the
 * grid, also when it imports the grid and uses a CommonJS library that
 * requires it: with two copies the contexts don't match and the grid crashes.
 * So `import` and `require` have to give the same file:
 * - `module`: bundlers load the ES file for both. Node doesn't know it;
 * - `node`: Node loads the CommonJS file for both, as it did before there was
 *   an `exports` map.
 *
 * The order is the priority: the first key that matches wins. Bundles made for
 * a server match both, and need the ES file: Vite can't run a CommonJS file
 * that it doesn't leave to Node (`ssr.noExternal`), and webpack can't drop the
 * unused parts of one.
 */
const build = (mjs: string, js: string, nodeJs = js) => ({
  module: esm(mjs),
  node: cjs(nodeJs),
  import: esm(mjs),
  require: cjs(js),
});

// Node picks the build by NODE_ENV, see above
const production = build('./index.mjs', './index.js', './index.node.js');
const development = build('./index.dev.mjs', './index.dev.js');

const root = {
  // first: after `import` / `require` no tool would ever pick it, and none
  // would say so
  development,
  ...production,
  default: esm('./index.mjs'),
};

export const packageEntryPoints = {
  main: 'index.js',
  module: 'index.mjs',
  typings: 'index.d.ts',
  // never `false`: bundlers would drop the imports of the CSS files
  sideEffects: ['*.css'],
  exports: {
    '.': root,
    // `<package>/index` resolved before there was an `exports` map
    './index': root,
    // the development build, for setups that don't set the "development"
    // condition: the target of an alias. Imported next to the package itself
    // it would be a second copy of the grid.
    './dev': { ...development, default: esm('./index.dev.mjs') },
    './index.css': css('./index.css'),
    './theme/*.css': css('./theme/*.css'),
    './theme/*': './theme/*',
    './package.json': './package.json',
    // the other files, importable before there was an `exports` map
    './*': './*',
  },
};

/**
 * The build time: `publishedAt` in package.json, and `__VERSION_TIMESTAMP__`
 * in the code, which the license check compares with the end date of the
 * license. The development and the production build are separate runs of tsup
 * (the `esbuild` scripts): they get one time through the environment, so the
 * two builds never disagree about a license.
 */
export const PUBLISHED_AT =
  Number(process.env.INFINITE_PUBLISHED_AT) || Date.now();
