import { defineConfig, Options } from 'tsup';

// @ts-ignore
import packageJSON from './package.json';

import fs from 'fs';
import path from 'path';

import { vanillaConfig } from './tsup-vanilla-extract-config';
import { frameworkResolvePlugin } from './framework-resolve-plugin';
import { angularCssFromSourcePlugin } from './angular-css-from-source-plugin';

/**
 * Build config for @infinite-table/infinite-angular.
 *
 * Angular components can't be bundled from source: the Angular compiler
 * (ngc, tsconfig.angular.json, partial compilation) emits plain ES modules
 * into .angular-out first, keeping the file names (`Foo.angular.js`,
 * `styles.css.js`). This config then bundles that emit like the React and
 * Vue builds bundle the source:
 * - the framework resolve plugin prefers `.angular.js` siblings (TypeScript
 *   doesn't rewrite `./Foo` to `./Foo.angular`)
 * - vanilla-extract compiles the `.css.js` files, from their `.css.ts`
 *   source (angular-css-from-source-plugin.ts) so the class names are the
 *   React/Vue ones
 * - the same build-time defines
 *
 * The output is one FESM (fesm2022/infinite-angular.mjs) plus index.css -
 * the Angular Package Format layout. Run `npm run build:angular`.
 */

const { dependencies } = packageJSON;

const PUBLISHED_AT = Date.now();

const OUT_DIR = process.env.INFINITE_OUT_FOLDER || 'dist-angular';

export const tsupAngularConfig: Options = {
  entry: { 'infinite-angular': './.angular-out/index.angular.js' },
  outDir: path.join(OUT_DIR, 'fesm2022'),
  format: ['esm'],
  target: 'es2022',
  outExtension: () => ({ js: '.mjs' }),
  splitting: false,
  sourcemap: false,
  // the Angular Package Format ships readable (unminified) code; the app's
  // build minifies it
  minify: false,
  bundle: true,
  clean: true,
  external: [/^@angular\//, 'rxjs', /^rxjs\//],
  // tsup externalizes the package.json dependencies by default; the package
  // has no dependencies besides Angular, so they are bundled
  noExternal: Object.keys(dependencies),
  // read by check-angular-package.cjs (the bare imports of the bundle), then removed
  metafile: true,
  onSuccess: async () => {
    const cssFrom = path.join(OUT_DIR, 'fesm2022', 'infinite-angular.css');
    if (fs.existsSync(cssFrom)) {
      fs.renameSync(cssFrom, path.join(OUT_DIR, 'index.css'));
    }

    const json: any = {
      name: '@infinite-table/infinite-angular',
      description:
        'Infinite Table: a virtualized DataGrid for Angular with sorting, filtering, row grouping, pivoting, aggregations, tree data, master-detail, lazy loading and Excel export. Every feature is free with a "Powered by" footer link.',
      homepage: 'https://infinite-table.com/angular',
      keywords: [
        'angular',
        'infinite-table',
        'angular-table',
        'table',
        'datagrid',
        'data-grid',
        'pivot',
        'pivot-table',
        'tree-grid',
        'grouping',
        'virtualized',
        'excel-export',
        'angular-datagrid',
      ],
      author: packageJSON.author,
      repository: packageJSON.repository,
      bugs: packageJSON.bugs,
      license: packageJSON.license,
      version: packageJSON.version,
      type: 'module',
      module: 'fesm2022/infinite-angular.mjs',
      typings: 'index.d.ts',
      exports: {
        './package.json': { default: './package.json' },
        './index.css': { default: './index.css' },
        './theme/*': { default: './theme/*' },
        '.': {
          types: './index.d.ts',
          default: './fesm2022/infinite-angular.mjs',
        },
      },
      sideEffects: ['*.css'],
      peerDependencies: {
        '@angular/core': '^22.0.0',
      },
      publishedAt: PUBLISHED_AT,
    };
    Object.keys(json).forEach((key) => {
      if (json[key] === undefined) {
        delete json[key];
      }
    });

    fs.writeFileSync(
      path.join(OUT_DIR, 'package.json'),
      JSON.stringify(json, null, 2),
      'utf8',
    );
    console.log('Files generated in ' + OUT_DIR + ' folder');
  },

  esbuildOptions: (options) => {
    // esbuild escapes non-ASCII identifiers by default (`ɵcmp` becomes
    // `ɵcmp`); the Angular linker looks for the literal
    // `ɵɵngDeclareComponent` and would silently skip the file
    options.charset = 'utf8';
    options.define = {
      // the published package is a prod build; the examples/Playwright flow
      // uses the dev build (INFINITE_DEV=true), see tsup.vue.config.ts
      __DEV__: JSON.stringify(process.env.INFINITE_DEV === 'true'),
      // Angular's own flag: the Angular CLI (and the other Angular builds)
      // define it as false in an optimized build, and their minifier removes
      // the code. It has to be replaced at every use, as here: read through a
      // constant or a function, the code would stay in the app's bundle.
      // It is set by @angular/core, which this file imports.
      __DEV_CHECKS__:
        process.env.INFINITE_DEV === 'true' ? 'true' : 'ngDevMode',
      __VERSION__: JSON.stringify(require('./package.json').version),
      __VERSION_TIMESTAMP__: JSON.stringify(PUBLISHED_AT),
    };
  },
  esbuildPlugins: [
    angularCssFromSourcePlugin(__dirname),
    frameworkResolvePlugin('angular'),
    vanillaConfig,
  ],
};

export default defineConfig(tsupAngularConfig);
